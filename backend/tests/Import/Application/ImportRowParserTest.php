<?php

declare(strict_types=1);

namespace App\Tests\Import\Application;

use App\Import\Application\ImportRowParser;
use App\Import\Application\MappingInput;
use App\Import\Domain\RowError;
use PHPUnit\Framework\TestCase;

final class ImportRowParserTest extends TestCase
{
    private static function amountMapping(string $dateFormat = 'd/m/Y'): MappingInput
    {
        return new MappingInput(dateColumn: 0, descriptionColumn: 1, dateFormat: $dateFormat, amountColumn: 2);
    }

    public function testValidPortugueseRow(): void
    {
        $row = (new ImportRowParser())->parse(['01/12/2026', '  Supermercado   Continente ', '-1.045,20'], self::amountMapping());

        self::assertTrue($row->isValid());
        self::assertSame('2026-12-01', $row->date?->format('Y-m-d'));
        self::assertSame('-1045.20', $row->amount);
        self::assertSame('Supermercado Continente', $row->description);
    }

    public function testIsoDate(): void
    {
        $row = (new ImportRowParser())->parse(['2026-12-01', 'Renda', '-650,00'], self::amountMapping('Y-m-d'));

        self::assertSame('2026-12-01', $row->date?->format('Y-m-d'));
    }

    public function testImpossibleDatesAreInvalid(): void
    {
        foreach (['32/12/2026', '29/02/2027', '01/13/2026', '2026-12-01', '01/12/26', ''] as $date) {
            $row = (new ImportRowParser())->parse([$date, 'Renda', '-650,00'], self::amountMapping());
            self::assertSame(RowError::INVALID_DATE, $row->error, $date);
            self::assertNull($row->date);
        }
        $row = (new ImportRowParser())->parse(['32/12/2026', 'Renda', '-650,00'], self::amountMapping());
        self::assertSame('Invalid date "32/12/2026".', $row->errorMessage);
        self::assertSame('Renda', $row->description);
    }

    public function testRowBeforeTheOpeningOfTheAccountIsInvalid(): void
    {
        $parser = new ImportRowParser();
        $opening = new \DateTimeImmutable('2026-12-01');

        $before = $parser->parse(['30/11/2026', 'Renda', '-650,00'], self::amountMapping(), 2, $opening);
        self::assertSame(RowError::BEFORE_OPENING_DATE, $before->error);
        self::assertSame('Date "30/11/2026" is before the opening date of the account.', $before->errorMessage);

        self::assertTrue($parser->parse(['01/12/2026', 'Renda', '-650,00'], self::amountMapping(), 2, $opening)->isValid(), 'the opening day itself is fine');
    }

    public function testLeapDay(): void
    {
        self::assertTrue((new ImportRowParser())->parse(['29/02/2028', 'Renda', '-1'], self::amountMapping())->isValid());
    }

    public function testInvalidAndZeroAmounts(): void
    {
        $parser = new ImportRowParser();

        self::assertSame(RowError::INVALID_AMOUNT, $parser->parse(['01/12/2026', 'X', 'abc'], self::amountMapping())->error);
        self::assertSame(RowError::ZERO_AMOUNT, $parser->parse(['01/12/2026', 'X', '0,00'], self::amountMapping())->error);
    }

    public function testCurrencyWithoutDecimalsRejectsCents(): void
    {
        $parser = new ImportRowParser();

        self::assertSame(RowError::INVALID_AMOUNT, $parser->parse(['01/12/2026', 'X', '12,50'], self::amountMapping(), 0)->error);
        self::assertSame('1200.00', $parser->parse(['01/12/2026', 'X', '1.200'], self::amountMapping(), 0)->amount);
    }

    public function testShortLineIsMissingAColumn(): void
    {
        $row = (new ImportRowParser())->parse(['01/12/2026', 'X'], self::amountMapping());

        self::assertSame(RowError::MISSING_COLUMN, $row->error);
        self::assertSame('The line has 2 column(s), fewer than the mapping needs.', $row->errorMessage);
    }

    public function testMissingDescription(): void
    {
        self::assertSame(RowError::MISSING_DESCRIPTION, (new ImportRowParser())->parse(['01/12/2026', '  ', '-1,00'], self::amountMapping())->error);
    }

    public function testDebitAndCreditColumns(): void
    {
        $m = new MappingInput(dateColumn: 0, descriptionColumn: 1, debitColumn: 2, creditColumn: 3);
        $parser = new ImportRowParser();

        self::assertSame('-45.20', $parser->parse(['01/12/2026', 'Compra', '45,20', ''], $m)->amount, 'debit without sign');
        self::assertSame('-45.20', $parser->parse(['01/12/2026', 'Compra', '-45,20', ''], $m)->amount, 'debit with sign');
        self::assertSame('1850.00', $parser->parse(['01/12/2026', 'Salário', '', '1.850,00'], $m)->amount);
        self::assertSame(RowError::INVALID_AMOUNT, $parser->parse(['01/12/2026', 'X', '', ''], $m)->error);
        self::assertSame(RowError::INVALID_AMOUNT, $parser->parse(['01/12/2026', 'X', 'abc', '10,00'], $m)->error);
        // each cell fits NUMERIC(19,4), the difference does not
        self::assertSame(RowError::INVALID_AMOUNT, $parser->parse(['01/12/2026', 'X', '999999999999999,00', '-999999999999999,00'], $m)->error);
    }
}
