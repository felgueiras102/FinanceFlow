<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use App\Identity\Domain\User;
use App\Import\Application\ImportBatchExpirer;
use App\Import\Application\ReviewImportRow;
use App\Import\Infrastructure\ImportBatchRepository;
use App\Import\Infrastructure\ImportRowRepository;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

/** Expiry, the second batch of the same file, and the chunked paths. */
final class ImportLifecycleTest extends ImportTestCase
{
    private const string CSV = "Data;Descrição;Valor\r\n"
        ."01/12/2026;Supermercado Continente;-45,20\r\n"
        ."02/12/2026;Salário;1.850,00\r\n"
        ."03/12/2026;Farmácia;-12,00\r\n";

    /** @return array{0: KernelBrowser, 1: User, 2: string} */
    private function userWithAccount(): array
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();

        return [$client, $user, $this->createAccount($client, $user)];
    }

    private function conn(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    public function testSecondBatchOfTheSameFileImportsNothing(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        // both reviewed before either is confirmed: the mapping finds no duplicates in either
        $first = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $second = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        self::assertSame(3, ((array) $this->show($client, $user, $second)['summary'])['valid'] ?? null);

        self::assertSame(3, $this->confirm($client, $user, $first)['imported']);
        self::assertSame(['id' => $second, 'status' => 'CONFIRMED', 'imported' => 0], $this->confirm($client, $user, $second));

        $summary = (array) $this->show($client, $user, $second)['summary'];
        self::assertSame([0, 3, 0], [$summary['valid'], $summary['duplicate'], $summary['imported']]);
        self::assertSame(['ALREADY_IMPORTED', 'ALREADY_IMPORTED', 'ALREADY_IMPORTED'], array_column($this->rows($client, $user, $second), 'errorCode'));
        self::assertSame(3, $this->conn()->fetchOne('SELECT COUNT(*) FROM transaction WHERE account_id = ?', [$accountId]));
    }

    public function testForcedRowIsImportedEvenIfAnotherBatchImportedIt(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $first = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $this->confirm($client, $user, $first);
        $second = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $rowId = $this->rows($client, $user, $second)[0]['id'];
        self::assertIsString($rowId);
        $this->requestAs($client, $user, 'PATCH', "/api/v1/imports/$second/rows/$rowId", ['action' => 'force']);

        self::assertSame(1, $this->confirm($client, $user, $second)['imported']);
    }

    public function testReversedTransactionStillCountsAsImported(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $this->confirm($client, $user, $this->uploadAndMap($client, $user, $accountId, self::CSV));
        $this->requestAs($client, $user, 'GET', "/api/v1/transactions?accountId=$accountId&q=Farm");
        $transactionId = ((array) ((array) self::json($client)['items'])[0])['id'];
        self::assertIsString($transactionId);
        $this->requestAs($client, $user, 'POST', "/api/v1/transactions/$transactionId/reversal");
        self::assertResponseStatusCodeSame(201);

        $again = $this->uploadOk($client, $user, $accountId, self::CSV);

        self::assertSame(3, $this->map($client, $user, $again)['duplicateRows'], 'the user can force the row to import it again');
    }

    public function testBatchOlderThan24HoursCannotChange(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $rowId = $this->rows($client, $user, $id)[0]['id'];
        self::assertIsString($rowId);
        // the hourly job has not run yet
        $this->conn()->executeStatement("UPDATE import_batch SET created_at = created_at - interval '24 hours 1 minute' WHERE id = ?", [$id]);

        $this->map($client, $user, $id);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
        $this->requestAs($client, $user, 'PATCH', "/api/v1/imports/$id/rows/$rowId", ['action' => 'skip']);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
        $this->requestAs($client, $user, 'PUT', "/api/v1/imports/$id/rows/$rowId/category", ['categoryId' => null]);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
        $this->confirm($client, $user, $id);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
        self::assertSame(0, $this->conn()->fetchOne('SELECT COUNT(*) FROM transaction WHERE account_id = ?', [$accountId]));
    }

    public function testExpiredBatch(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $this->conn()->executeStatement("UPDATE import_batch SET created_at = created_at - interval '25 hours' WHERE id = ?", [$id]);
        self::getContainer()->get(ImportBatchExpirer::class)->run();

        $batch = $this->show($client, $user, $id);
        self::assertSame('EXPIRED', $batch['status']);
        self::assertArrayNotHasKey('preview', $batch);
        self::assertSame(['items' => [], 'page' => 1, 'limit' => 50, 'total' => 0], $batch['rows']);
        self::assertSame([
            'total' => 0, 'valid' => 0, 'invalid' => 0, 'duplicate' => 0, 'skipped' => 0, 'imported' => 0, 'uncategorized' => 0,
            'inflow' => '0.00', 'outflow' => '0.00', 'net' => '0.00', 'firstDate' => null, 'lastDate' => null,
        ], $batch['summary']);

        $this->map($client, $user, $id);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
        $this->confirm($client, $user, $id);
        self::assertProblem($client, 409, 'This import has expired.');
        self::assertSame('IMPORT_EXPIRED', self::json($client)['code']);
    }

    public function testArchivedCategoryIsShownAsUncategorized(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $categoryId = $this->createCategory($client, $user, 'Supermercado');
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $rowId = $this->rows($client, $user, $id)[0]['id'];
        self::assertIsString($rowId);
        $this->requestAs($client, $user, 'PUT', "/api/v1/imports/$id/rows/$rowId/category", ['categoryId' => $categoryId]);
        self::assertSame($categoryId, self::json($client)['categoryId']);
        $uncategorized = ((array) $this->show($client, $user, $id)['summary'])['uncategorized'];
        self::assertIsInt($uncategorized);

        $this->requestAs($client, $user, 'POST', "/api/v1/categories/$categoryId/archive");
        self::assertResponseIsSuccessful();

        $row = $this->rows($client, $user, $id)[0];
        self::assertSame([null, false], [$row['categoryId'], $row['categorySuggested']]);
        self::assertSame($uncategorized + 1, ((array) $this->show($client, $user, $id)['summary'])['uncategorized'], 'the summary and the rows agree');
    }

    public function testRowDeletedByANewMappingIsNotFound(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        $container = $client->getContainer();
        $batch = $container->get(ImportBatchRepository::class)->find(Uuid::fromString($id));
        self::assertNotNull($batch);
        $row = $container->get(ImportRowRepository::class)->findOneBy(['batch' => $batch]);
        self::assertNotNull($row);
        $container->get(Connection::class)->executeStatement('DELETE FROM import_row WHERE id = ?', [$row->getId()->toRfc4122()]);

        $this->expectException(NotFoundHttpException::class);
        $this->expectExceptionMessage('Row not found.');
        $container->get(ReviewImportRow::class)->act($batch, $row, 'skip');
    }

    public function testMoreThan500RowsAreMappedAndConfirmed(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $csv = "Data;Descrição;Valor\r\n";
        for ($i = 1; $i <= 620; ++$i) {
            $csv .= sprintf("01/12/2026;Compra %d;-%d,%02d\r\n", $i, $i, $i % 100);
        }
        $id = $this->uploadOk($client, $user, $accountId, $csv);

        self::assertSame(['id' => $id, 'status' => 'VALIDATED', 'totalRows' => 620, 'validRows' => 620, 'invalidRows' => 0, 'duplicateRows' => 0], $this->map($client, $user, $id));
        self::assertSame(620, $this->confirm($client, $user, $id)['imported']);
        self::assertSame(620, $this->conn()->fetchOne('SELECT COUNT(*) FROM transaction WHERE account_id = ? AND import_fingerprint IS NOT NULL', [$accountId]));
        self::assertSame(0, $this->conn()->fetchOne("SELECT COUNT(*) FROM import_row WHERE batch_id = ? AND status <> 'IMPORTED'", [$id]));
    }

    public function testTooManyMappingsReturn429(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadOk($client, $user, $accountId, self::CSV);
        self::assertTrue(self::getContainer()->get('limiter.csv_mapping')->create($user->getId()->toRfc4122())->consume(30)->isAccepted());

        $this->map($client, $user, $id);

        self::assertResponseStatusCodeSame(429);
        self::assertGreaterThan(0, (int) $client->getResponse()->headers->get('Retry-After'));
    }
}
