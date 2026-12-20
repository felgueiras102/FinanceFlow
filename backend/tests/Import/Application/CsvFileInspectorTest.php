<?php

declare(strict_types=1);

namespace App\Tests\Import\Application;

use App\Import\Application\CsvFileInspector;
use App\Import\Application\InvalidCsvFile;
use PHPUnit\Framework\TestCase;

final class CsvFileInspectorTest extends TestCase
{
    private string $path;

    protected function setUp(): void
    {
        $this->path = (string) tempnam(sys_get_temp_dir(), 'csv');
    }

    protected function tearDown(): void
    {
        @unlink($this->path);
    }

    /** @return array{encoding: string, delimiter: string, totalRows: int, preview: list<list<string>>} */
    private function inspect(string $content): array
    {
        file_put_contents($this->path, $content);

        return (new CsvFileInspector())->inspect($this->path);
    }

    private function assertRejected(string $content, string $message): void
    {
        try {
            $this->inspect($content);
            self::fail('The file was accepted.');
        } catch (InvalidCsvFile $e) {
            self::assertSame(422, $e->getStatusCode());
            self::assertSame($message, $e->getMessage());
        }
    }

    public function testUtf8WithBomAndSemicolons(): void
    {
        $info = $this->inspect("\xEF\xBB\xBFData;Descrição;Valor\r\n01/12/2026;Salário;1.850,00\r\n\r\n");

        self::assertSame('UTF-8', $info['encoding']);
        self::assertSame(';', $info['delimiter']);
        self::assertSame(2, $info['totalRows'], 'the blank line is not a record');
        self::assertSame([['Data', 'Descrição', 'Valor'], ['01/12/2026', 'Salário', '1.850,00']], $info['preview']);
    }

    public function testLatin1IsDetectedAndConverted(): void
    {
        $info = $this->inspect(mb_convert_encoding("Data;Descrição;Valor\n01/12/2026;Salário;1.850,00\n", 'ISO-8859-1', 'UTF-8'));

        self::assertSame('ISO-8859-1', $info['encoding']);
        self::assertSame('Descrição', $info['preview'][0][1]);
        self::assertSame('Salário', $info['preview'][1][1]);
    }

    public function testCommaSeparatorAndQuotedCells(): void
    {
        $info = $this->inspect("Date,Description,Amount\n2026-12-01,\"Rent, December\",-650.00\n");

        self::assertSame(',', $info['delimiter']);
        self::assertSame('Rent, December', $info['preview'][1][1]);
    }

    public function testPreviewHasAtMostFiveRecords(): void
    {
        $info = $this->inspect(str_repeat("01/12/2026;Café;-0,80\n", 8));

        self::assertSame(8, $info['totalRows']);
        self::assertCount(5, $info['preview']);
    }

    public function testRejectedFiles(): void
    {
        $this->assertRejected("  \r\n\r\n", 'The file is empty.');
        $this->assertRejected("\xEF\xBB\xBF", 'The file is empty.');
        $this->assertRejected("Data;Valor\n\x00\x01\x02\x03", 'The file looks binary, not CSV.');
        $this->assertRejected("só uma coluna\noutra linha\n", 'Could not detect the column separator (";" or ",").');
        $this->assertRejected(str_repeat("01/12/2026;Linha;-1,00\n", CsvFileInspector::MAX_LINES + 1), 'The file has more than 10000 lines.');
    }

    public function testTooManyColumns(): void
    {
        try {
            $this->inspect(implode(';', range(1, 101))."\n");
            self::fail('101 columns were accepted.');
        } catch (InvalidCsvFile $e) {
            self::assertSame(['TOO_MANY_COLUMNS', 'The file has more than 100 columns.'], [$e->getProblemCode(), $e->getMessage()]);
        }
        self::assertCount(100, $this->inspect(implode(';', range(1, 100))."\n")['preview'][0]);
    }

    public function testLongCellsAreCut(): void
    {
        $info = $this->inspect('01/12/2026;'.str_repeat('é', 2000).";-1,00\n");

        self::assertSame(1024, \strlen($info['preview'][0][1]));
        self::assertTrue(mb_check_encoding($info['preview'][0][1], 'UTF-8'), 'never cut in the middle of a character');
    }

    public function testTenThousandLinesAreAccepted(): void
    {
        self::assertSame(CsvFileInspector::MAX_LINES, $this->inspect(str_repeat("01/12/2026;Linha;-1,00\n", CsvFileInspector::MAX_LINES))['totalRows']);
    }
}
