<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use App\Identity\Domain\User;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class ReviewAndConfirmTest extends ImportTestCase
{
    /** 3 valid rows, 1 invalid and 1 repeated. */
    private const string CSV = "Data;Descrição;Valor\r\n"
        ."01/12/2026;Supermercado Continente;-45,20\r\n"
        ."01/12/2026;Supermercado Continente;-45,20\r\n"
        ."02/12/2026;Salário;1.850,00\r\n"
        ."03/12/2026;Farmácia;-12,00\r\n"
        ."32/12/2026;Data inválida;-10,00\r\n";

    /** @return array{0: KernelBrowser, 1: User, 2: string, 3: string} client, user, account id, batch id */
    private function validatedBatch(): array
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);

        return [$client, $user, $accountId, $this->uploadAndMap($client, $user, $accountId, self::CSV)];
    }

    /** @return array<mixed> */
    private function rowAction(KernelBrowser $client, User $user, string $batchId, string $rowId, string $action): array
    {
        $this->requestAs($client, $user, 'PATCH', "/api/v1/imports/$batchId/rows/$rowId", ['action' => $action]);

        return self::json($client);
    }

    /** @return array<mixed> */
    private function summary(KernelBrowser $client, User $user, string $batchId): array
    {
        $summary = $this->show($client, $user, $batchId)['summary'];
        self::assertIsArray($summary);

        return $summary;
    }

    public function testRowsArePaginatedAndFilteredByStatus(): void
    {
        [$client, $user, , $id] = $this->validatedBatch();

        $duplicates = $this->show($client, $user, $id, 'status=DUPLICATE');
        self::assertIsArray($duplicates['rows']);
        self::assertSame(1, $duplicates['rows']['total']);
        self::assertIsArray($duplicates['rows']['items']);
        self::assertSame([3], array_column($duplicates['rows']['items'], 'rowNumber'));

        $page = $this->show($client, $user, $id, 'page=2&limit=2');
        self::assertIsArray($page['rows']);
        self::assertSame(['page' => 2, 'limit' => 2, 'total' => 5], array_diff_key($page['rows'], ['items' => 0]));
        self::assertSame([4, 5], array_column((array) $page['rows']['items'], 'rowNumber'));

        $this->requestAs($client, $user, 'GET', "/api/v1/imports/$id?status=WRONG&limit=1000");
        self::assertResponseStatusCodeSame(422);
        $errors = self::json($client)['errors'];
        self::assertIsArray($errors);
        self::assertSame(['limit', 'status'], array_keys($errors));
    }

    public function testForceUnforceAndSkip(): void
    {
        [$client, $user, , $id] = $this->validatedBatch();
        $rows = $this->rows($client, $user, $id);
        [$first, $repeated, , , $invalid] = $rows;
        self::assertIsString($repeated['id']);
        self::assertIsString($first['id']);
        self::assertIsString($invalid['id']);

        $forced = $this->rowAction($client, $user, $id, $repeated['id'], 'force');
        self::assertResponseIsSuccessful();
        self::assertSame(['VALID', true, 'REPEATED_IN_FILE'], [$forced['status'], $forced['forced'], $forced['errorCode']]);
        self::assertSame(4, $this->summary($client, $user, $id)['valid']);

        $undone = $this->rowAction($client, $user, $id, $repeated['id'], 'unforce');
        self::assertSame(['DUPLICATE', false], [$undone['status'], $undone['forced']]);

        $skipped = $this->rowAction($client, $user, $id, $first['id'], 'skip');
        self::assertSame('SKIPPED', $skipped['status']);
        $summary = $this->summary($client, $user, $id);
        self::assertSame([2, 1, 1, 1], [$summary['valid'], $summary['invalid'], $summary['duplicate'], $summary['skipped']]);

        $back = $this->rowAction($client, $user, $id, $first['id'], 'force');
        self::assertSame(['VALID', false], [$back['status'], $back['forced']]);

        $this->rowAction($client, $user, $id, $invalid['id'], 'force');
        self::assertProblem($client, 422, 'Only duplicate or skipped rows can be imported.');
        $this->rowAction($client, $user, $id, $first['id'], 'unforce');
        self::assertProblem($client, 422, 'Only forced duplicate rows can be undone.');
        $this->rowAction($client, $user, $id, $first['id'], 'delete');
        self::assertResponseStatusCodeSame(422);
    }

    public function testRowOfAnotherBatchOrUserIsNotFound(): void
    {
        [$client, $user, $accountId, $id] = $this->validatedBatch();
        $otherBatch = $this->uploadAndMap($client, $user, $accountId, self::PT_CSV);
        $rowId = $this->rows($client, $user, $otherBatch)[0]['id'];
        self::assertIsString($rowId);

        $this->rowAction($client, $user, $id, $rowId, 'skip');
        self::assertProblem($client, 404, 'Row not found.');

        $this->assertNotVisibleToOtherUser($client, 'PATCH', "/api/v1/imports/$otherBatch/rows/$rowId", ['action' => 'skip']);
        $this->assertNotVisibleToOtherUser($client, 'POST', "/api/v1/imports/$otherBatch/confirm");
        self::assertSame('VALIDATED', $this->show($client, $user, $otherBatch)['status']);
    }

    public function testConfirmCreatesTheTransactionsOnce(): void
    {
        [$client, $user, $accountId, $id] = $this->validatedBatch();

        $result = $this->confirm($client, $user, $id);
        self::assertResponseIsSuccessful();
        self::assertSame(['id' => $id, 'status' => 'CONFIRMED', 'imported' => 3], $result);

        self::assertSame($result, $this->confirm($client, $user, $id), 'a second call returns the same result');

        $this->requestAs($client, $user, 'GET', "/api/v1/transactions?accountId=$accountId&sort=amount&direction=asc");
        $transactions = (array) self::json($client)['items'];
        self::assertCount(3, $transactions);
        $byDescription = array_column($transactions, null, 'description');
        $purchase = (array) $byDescription['Supermercado Continente'];
        self::assertSame(['EXPENSE', '45.20', '2026-12-01', 'IMPORTED', null],
            [$purchase['type'], $purchase['amount'], $purchase['date'], $purchase['origin'], $purchase['categoryId']]);
        self::assertSame(['INCOME', '1850.00'], [((array) $byDescription['Salário'])['type'], ((array) $byDescription['Salário'])['amount']]);

        $batch = $this->show($client, $user, $id);
        self::assertSame('CONFIRMED', $batch['status']);
        self::assertArrayNotHasKey('preview', $batch);
        self::assertIsString($batch['confirmedAt']);
        $summary = $batch['summary'];
        self::assertIsArray($summary);
        self::assertSame([0, 3, 1, 1], [$summary['valid'], $summary['imported'], $summary['invalid'], $summary['duplicate']]);
        self::assertSame(['inflow' => '1850.00', 'outflow' => '57.20', 'net' => '1792.80'], array_intersect_key($summary, array_flip(['inflow', 'outflow', 'net'])));

        $conn = self::getContainer()->get(Connection::class);
        self::assertSame(3, $conn->fetchOne("SELECT COUNT(*) FROM import_row WHERE batch_id = ? AND status = 'IMPORTED' AND transaction_id IS NOT NULL", [$id]));
        $changes = $conn->fetchOne("SELECT changes FROM audit_event WHERE action = 'import.confirmed' AND resource_id = ?", [$id]);
        self::assertIsString($changes);
        self::assertSame(['accountId' => $accountId, 'imported' => 3], json_decode($changes, true));

        // the file is deleted after the confirmation
        $dir = self::getContainer()->getParameter('app.imports_dir');
        self::assertFileDoesNotExist("$dir/$id.csv");
    }

    public function testRowsCannotChangeAfterConfirmation(): void
    {
        [$client, $user, , $id] = $this->validatedBatch();
        $rowId = $this->rows($client, $user, $id)[1]['id'];
        self::assertIsString($rowId);
        $this->confirm($client, $user, $id);

        $this->rowAction($client, $user, $id, $rowId, 'force');

        self::assertProblem($client, 409, 'Rows can only change while the import is being reviewed.');
        self::assertSame('IMPORT_NOT_EDITABLE', self::json($client)['code']);
    }

    public function testConfirmNeedsAMapping(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user));

        $this->confirm($client, $user, $id);

        self::assertProblem($client, 409, 'Map the columns before confirming.');
        self::assertSame('IMPORT_NOT_MAPPED', self::json($client)['code']);
    }

    public function testConfirmIntoArchivedAccountIsRejected(): void
    {
        [$client, $user, $accountId, $id] = $this->validatedBatch();
        $this->requestAs($client, $user, 'POST', "/api/v1/accounts/$accountId/archive");
        self::assertResponseIsSuccessful();

        $this->confirm($client, $user, $id);

        self::assertProblem($client, 422, 'Account is archived.');
        self::assertSame('ACCOUNT_ARCHIVED', self::json($client)['code']);
        self::assertSame('VALIDATED', $this->show($client, $user, $id)['status']);
    }

    public function testListShowsOnlyTheUsersBatchesNewestFirst(): void
    {
        [$client, $user, $accountId, $first] = $this->validatedBatch();
        $second = $this->uploadOk($client, $user, $accountId);

        $this->requestAs($client, $user, 'GET', '/api/v1/imports?limit=10');
        $list = self::json($client);
        self::assertSame(['page' => 1, 'limit' => 10, 'total' => 2], array_diff_key($list, ['items' => 0]));
        $items = (array) $list['items'];
        self::assertSame([$second, $first], array_column($items, 'id'));
        self::assertSame([
            'id' => $first, 'filename' => 'extrato.csv', 'accountId' => $accountId, 'status' => 'VALIDATED',
            'totalRows' => 5, 'valid' => 3, 'invalid' => 1, 'duplicate' => 1, 'imported' => 0,
        ], array_diff_key((array) $items[1], ['createdAt' => 0]));

        $this->requestAs($client, $this->createVerifiedUser(), 'GET', '/api/v1/imports');
        self::assertSame(['items' => [], 'page' => 1, 'limit' => 20, 'total' => 0], self::json($client));

        $this->requestAs($client, $user, 'GET', '/api/v1/imports?page=0');
        self::assertResponseStatusCodeSame(422);
    }
}
