<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Import\Infrastructure\ImportFiles;
use Symfony\Component\Uid\Uuid;

/**
 * Ficheiros maliciosos na importação. O binário, os 5 MB e as 10 000 linhas já têm testes próprios
 * no UploadCsvTest; aqui ficam o nome do ficheiro, o conteúdo disfarçado e a injeção de fórmulas.
 */
final class MaliciousUploadTest extends SecurityTestCase
{
    /** @return iterable<string, array{string}> */
    public static function traversalNames(): iterable
    {
        yield 'caminho relativo para public/' => ['../../public/evil.php'];
        yield 'caminho absoluto' => ['/var/www/html/public/evil.php'];
        yield 'barras do Windows' => ['..\\..\\public\\evil.php'];
    }

    /** O nome original nunca é usado no disco: o ficheiro fica em var/imports/{uuid}.csv. */
    #[\PHPUnit\Framework\Attributes\DataProvider('traversalNames')]
    public function testOriginalFilenameIsNeverUsedOnDisk(string $filename): void
    {
        $user = $this->verifiedUser();
        $projectDir = self::getContainer()->getParameter('kernel.project_dir');

        $this->upload($this->client, $user, $this->account($user)['id'], self::PT_CSV, $filename);

        self::assertResponseStatusCodeSame(201);
        $id = self::json($this->client)['id'];
        self::assertIsString($id);
        self::assertFileDoesNotExist($projectDir.'/public/evil.php');
        $stored = self::getContainer()->get(ImportFiles::class)->path(Uuid::fromString($id));
        self::assertFileExists($stored);
        self::assertSame($id.'.csv', basename($stored));
        self::assertStringNotContainsString('..', $stored);
        // o nome só aparece como texto, sem caminho
        $this->send($user, 'GET', '/api/v1/imports/'.$id);
        $stored = self::json($this->client)['filename'];
        self::assertIsString($stored);
        self::assertStringNotContainsString('/', $stored);
        self::assertStringNotContainsString('\\', $stored);
    }

    /** @return iterable<string, array{string}> */
    public static function disguisedFiles(): iterable
    {
        yield 'PHP com extensão .csv' => ["<?php system(\$_GET['c']); ?>\n"];
        yield 'página HTML com extensão .csv' => ["<!doctype html><html><body><script>alert(1)</script></body></html>\n"];
        yield 'HTML dentro de um CSV' => ["Data;Descrição;Valor\n01/12/2026;<script>alert(1)</script>;-1,00\n"];
    }

    /** Conteúdo que não é um extrato: recusado (422) e nada fica guardado. */
    #[\PHPUnit\Framework\Attributes\DataProvider('disguisedFiles')]
    public function testDisguisedContentIsRejected(string $content): void
    {
        $user = $this->verifiedUser();

        $this->upload($this->client, $user, $this->account($user)['id'], $content, 'extrato.csv');

        self::assertResponseStatusCodeSame(422);
        self::assertContains(self::json($this->client)['code'], ['FILE_NOT_CSV', 'FILE_BINARY', 'SEPARATOR_NOT_DETECTED']);
        $this->send($user, 'GET', '/api/v1/imports');
        self::assertSame([], self::json($this->client)['items']);
    }

    public function testFormulaInDescriptionIsImportedAsTextAndNeutralisedOnExport(): void
    {
        $user = $this->verifiedUser();
        $account = $this->account($user)['id'];
        $formula = "=cmd|' /C calc'!A0";

        $batch = $this->uploadAndMap($this->client, $user, $account, "Data;Descrição;Valor\n01/12/2026;$formula;-1,00\n");
        $this->confirm($this->client, $user, $batch);
        self::assertResponseIsSuccessful();

        $this->send($user, 'POST', '/api/v1/me/export?format=csv');
        self::assertResponseHeaderSame('Content-Type', 'application/zip');
        $transactions = $this->unzip()['transactions.csv'];
        self::assertStringContainsString(";\"'=cmd|' /C calc'!A0\";", $transactions, 'A fórmula sai precedida de uma plica (#60).');
        self::assertDoesNotMatchRegularExpression('/(^|;)"?=cmd/m', $transactions, 'Nenhuma célula começa pela fórmula.');
    }

    /** @return array<string, string> nome do ficheiro => conteúdo */
    private function unzip(): array
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'zip');
        file_put_contents($path, (string) $this->client->getResponse()->getContent());
        $zip = new \ZipArchive();
        self::assertTrue($zip->open($path));
        $files = [];
        for ($i = 0; $i < $zip->numFiles; ++$i) {
            $name = (string) $zip->getNameIndex($i);
            $files[$name] = (string) $zip->getFromName($name);
        }
        $zip->close();
        unlink($path);

        return $files;
    }
}
