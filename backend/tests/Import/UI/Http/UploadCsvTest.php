<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use Symfony\Component\HttpFoundation\File\UploadedFile;

final class UploadCsvTest extends ImportTestCase
{
    /** @return array{0: \Symfony\Bundle\FrameworkBundle\KernelBrowser, 1: \App\Identity\Domain\User, 2: string} */
    private function verifiedUserWithAccount(): array
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();

        return [$client, $user, $this->createAccount($client, $user)];
    }

    public function testUploadCreatesBatchWithPreview(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, self::PT_CSV.str_repeat("04/12/2026;Café;-0,80\r\n", 3), '../../extrato dezembro.csv');

        self::assertResponseStatusCodeSame(201);
        $body = self::json($client);
        self::assertSame('UPLOADED', $body['status']);
        self::assertSame('extrato dezembro.csv', $body['filename'], 'the path is removed from the client name');
        self::assertSame('UTF-8', $body['encoding']);
        self::assertSame(';', $body['delimiter']);
        self::assertSame(8, $body['totalRows']);
        self::assertIsArray($body['preview']);
        self::assertCount(5, $body['preview']);
        self::assertSame(['Data', 'Descrição', 'Valor'], $body['preview'][0]);

        // stored outside public/, under the batch id
        self::assertIsString($body['id']);
        $dir = self::getContainer()->getParameter('app.imports_dir');
        self::assertFileExists($dir.'/'.$body['id'].'.csv');
        self::assertStringNotContainsString('/public', $dir);

        // GET returns the preview while the batch is UPLOADED
        $batch = $this->show($client, $user, $body['id']);
        self::assertSame($body['preview'], $batch['preview']);
        self::assertNull($batch['mapping']);
    }

    public function testUploadIsAudited(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $id = $this->uploadOk($client, $user, $accountId);

        $changes = self::getContainer()->get(\Doctrine\DBAL\Connection::class)->fetchOne(
            "SELECT changes FROM audit_event WHERE action = 'import.uploaded' AND resource_id = ?", [$id]);
        self::assertIsString($changes);
        self::assertSame(['accountId' => $accountId, 'filename' => 'extrato.csv', 'size' => \strlen(self::PT_CSV), 'rows' => 5], json_decode($changes, true));
    }

    public function testTooManyColumnsAreRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, implode(';', range(1, 101))."\n");

        self::assertProblem($client, 422, 'The file has more than 100 columns.');
        self::assertSame('TOO_MANY_COLUMNS', self::json($client)['code']);
    }

    public function testLatin1FileIsDetected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, (string) mb_convert_encoding(self::PT_CSV, 'ISO-8859-1', 'UTF-8'));

        self::assertResponseStatusCodeSame(201);
        $body = self::json($client);
        self::assertSame('ISO-8859-1', $body['encoding']);
        self::assertIsArray($body['preview']);
        self::assertSame(['02/12/2026', 'Salário', '1.850,00'], $body['preview'][2]);
    }

    public function testEmptyFileIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, '');

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame(['file' => ['An empty file is not allowed.']], self::json($client)['errors']);
        self::assertSame('FILE_EMPTY', self::json($client)['code']);
    }

    public function testFileWithOnlyBlankLinesIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, "   \r\n\r\n   \r\n");

        self::assertProblem($client, 422, 'The file is empty.');
        self::assertSame('FILE_EMPTY', self::json($client)['code']);
    }

    public function testBinaryFileIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, "\x89PNG\r\n\x1A\n".random_bytes(512), 'renamed.csv');

        self::assertResponseStatusCodeSame(422);
        self::assertSame(['file' => ['Only CSV files are accepted.']], self::json($client)['errors']);
        self::assertSame('FILE_BINARY', self::json($client)['code']);
    }

    /** PDF and xlsx (a zip) are not text/*: refused before the content is read. */
    public function testPdfAndSpreadsheetAreRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        foreach (["%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj\n<< /Type /Catalog >>\nendobj\n", "PK\x03\x04\x14\x00\x06\x00".random_bytes(512)] as $content) {
            $this->upload($client, $user, $accountId, $content, 'extrato.csv');

            self::assertResponseStatusCodeSame(422);
            self::assertSame('FILE_BINARY', self::json($client)['code']);
        }
    }

    /**
     * libmagic reports text/html for this file. It is still a valid CSV: the description is text,
     * escaped by React when shown, and by CsvSafe when exported.
     */
    /** HTML in a description is refused (MaliciousUploadTest), but as "not CSV", not as "binary". */
    public function testHtmlInADescriptionIsRefusedAsNotCsvRatherThanBinary(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();
        $csv = "Data;Descrição;Valor\r\n"
            ."01/12/2026;<script>alert(1)</script>;-45,20\r\n";
        self::assertStringStartsWith('text/html', (string) (new \finfo(\FILEINFO_MIME_TYPE))->buffer($csv), 'the case this test is about');

        $this->upload($client, $user, $accountId, $csv);

        self::assertResponseStatusCodeSame(422);
        self::assertSame('FILE_NOT_CSV', self::json($client)['code']);
    }

    public function testFileOver5MbIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $line = "01/12/2026;Uma descrição bastante longa para encher o ficheiro depressa;-1,00\n";
        $this->upload($client, $user, $accountId, str_repeat($line, (int) ceil(5_100_000 / \strlen($line))));

        self::assertResponseStatusCodeSame(422);
        $errors = self::json($client)['errors'];
        self::assertIsArray($errors);
        self::assertIsArray($errors['file']);
        self::assertIsString($errors['file'][0]);
        self::assertStringContainsString('too large', $errors['file'][0]);
        self::assertSame('FILE_TOO_LARGE', self::json($client)['code']);
    }

    /**
     * Over PHP's upload_max_filesize (2M by default, as in CI), the file never reaches the disk:
     * still FILE_TOO_LARGE, not a 500 from reading the type of a file that does not exist.
     */
    public function testFileOverThePhpUploadLimitIsRejectedAsTooLarge(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();
        $client->loginUser($user, 'api');

        $client->request('POST', '/api/v1/imports/csv', ['accountId' => $accountId],
            ['file' => new UploadedFile('', 'extrato.csv', null, \UPLOAD_ERR_INI_SIZE, true)],
            ['HTTP_X_CSRF_TOKEN' => $this->csrfToken($client, $user)]);

        self::assertResponseStatusCodeSame(422);
        self::assertSame('FILE_TOO_LARGE', self::json($client)['code']);
    }

    public function testFileOver10000LinesIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, str_repeat("01/12/2026;Linha;-1,00\n", 10_001));

        self::assertProblem($client, 422, 'The file has more than 10000 lines.');
        self::assertSame('TOO_MANY_LINES', self::json($client)['code']);
    }

    public function testFileWithoutSeparatorIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, "uma coluna\noutra linha\n");

        self::assertProblem($client, 422, 'Could not detect the column separator (";" or ",").');
        self::assertSame('SEPARATOR_NOT_DETECTED', self::json($client)['code']);
    }

    public function testMissingFileAndInvalidAccountId(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $client->request('POST', '/api/v1/imports/csv', ['accountId' => $accountId], [], ['HTTP_X_CSRF_TOKEN' => $this->csrfToken($client, $user)]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['file' => ['Choose a CSV file.']], self::json($client)['errors']);
        self::assertSame('FILE_MISSING', self::json($client)['code']);

        $this->upload($client, $user, 'not-a-uuid', self::PT_CSV);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['accountId' => ['This is not a valid UUID.']], self::json($client)['errors']);
        self::assertArrayNotHasKey('code', self::json($client));
    }

    public function testUnverifiedEmailIsForbidden(): void
    {
        $client = static::createClient();
        $user = $this->createUser();

        $this->upload($client, $user, $this->createAccount($client, $user), self::PT_CSV);

        self::assertProblem($client, 403, 'Verify your email first.');
        self::assertSame('EMAIL_NOT_VERIFIED', self::json($client)['code']);
    }

    public function testWithoutCsrfTokenIsForbidden(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();

        $this->upload($client, $user, $accountId, self::PT_CSV, withCsrf: false);

        self::assertProblem($client, 403, 'Invalid CSRF token.');
        self::assertSame('CSRF_INVALID', self::json($client)['code']);
    }

    public function testAnotherUsersAccountIsNotFound(): void
    {
        $client = static::createClient();
        $owner = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $owner);

        $this->upload($client, $this->createVerifiedUser(), $accountId, self::PT_CSV);

        self::assertProblem($client, 404, 'Account not found.');
    }

    public function testArchivedAccountIsRejected(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();
        $this->requestAs($client, $user, 'POST', "/api/v1/accounts/$accountId/archive");
        self::assertResponseIsSuccessful();

        $this->upload($client, $user, $accountId, self::PT_CSV);

        self::assertProblem($client, 422, 'Account is archived.');
        self::assertSame('ACCOUNT_ARCHIVED', self::json($client)['code']);
    }

    public function testTooManyUploadsReturn429(): void
    {
        [$client, $user, $accountId] = $this->verifiedUserWithAccount();
        $factory = self::getContainer()->get('limiter.csv_upload');
        self::assertTrue($factory->create($user->getId()->toRfc4122())->consume(20)->isAccepted());

        $this->upload($client, $user, $accountId, self::PT_CSV);

        self::assertResponseStatusCodeSame(429);
        self::assertGreaterThan(0, (int) $client->getResponse()->headers->get('Retry-After'));
    }
}
