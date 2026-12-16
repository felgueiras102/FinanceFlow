<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use Doctrine\DBAL\Connection;
use PHPUnit\Framework\Attributes\DataProvider;

final class UpdateTransactionTest extends LedgerTestCase
{
    private static function uri(string $id): string
    {
        return '/api/v1/transactions/'.$id;
    }

    /** @return list<mixed> as alterações de cada evento de edição da transação */
    private static function auditedChanges(string $id): array
    {
        $rows = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            "SELECT changes FROM audit_event WHERE action = 'transaction.updated' AND resource_type = 'transaction' AND resource_id = ? ORDER BY id", [$id]);

        return array_map(static function (mixed $row): mixed {
            self::assertIsString($row);

            return json_decode($row, true, flags: \JSON_THROW_ON_ERROR);
        }, $rows);
    }

    public function testUpdatesAllEditableFieldsAndAuditsThem(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $home = $this->createCategory($client, $alice, 'Casa');
        $leisure = $this->createCategory($client, $alice, 'Lazer');
        $id = $this->createExpense($client, $alice, $account, $home, ['description' => 'Café']);

        $this->requestAs($client, $alice, 'PATCH', self::uri($id),
            ['description' => ' Cinema ', 'categoryId' => $leisure, 'date' => '2026-03-02', 'amount' => '20']);

        self::assertResponseStatusCodeSame(200);
        $updated = self::json($client);
        self::assertSame([
            'id' => $id,
            'type' => 'EXPENSE',
            'accountId' => $account,
            'categoryId' => $leisure,
            'amount' => '20.00',
            'currency' => 'EUR',
            'date' => '2026-03-02',
            'description' => 'Cinema',
            'status' => 'CONFIRMED',
            'reversalOfId' => null,
        ], $updated);
        self::assertSame([[
            'description' => ['from' => 'Café', 'to' => 'Cinema'],
            'categoryId' => ['from' => $home, 'to' => $leisure],
            'date' => ['from' => '2026-03-01', 'to' => '2026-03-02'],
            'amount' => ['from' => '12.50', 'to' => '20.00'],
        ]], self::auditedChanges($id));

        $this->requestAs($client, $alice, 'GET', self::uri($id));
        self::assertSame($updated, self::json($client));
    }

    public function testAuditsOnlyTheFieldsThatChanged(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Casa');
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $category, ['description' => 'Café']);

        // os mesmos valores, mesmo escritos de outra forma, não são uma alteração
        $same = ['description' => 'Café ', 'categoryId' => $category, 'date' => '2026-03-01', 'amount' => '12.5'];
        foreach ([[], $same] as $payload) {
            $this->requestAs($client, $alice, 'PATCH', self::uri($id), $payload);
            self::assertResponseStatusCodeSame(200);
        }
        self::assertSame([], self::auditedChanges($id));

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), [...$same, 'description' => '']);
        self::assertResponseStatusCodeSame(200);
        self::assertSame([['description' => ['from' => 'Café', 'to' => '']]], self::auditedChanges($id));
    }

    public function testAccountCannotBeChanged(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $id = $this->createExpense($client, $alice, $account, $this->createCategory($client, $alice, 'Casa'));

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['accountId' => $this->createAccount($client, $alice), 'amount' => '20.00']);

        self::assertProblem($client, 422, 'The request contains invalid fields.');
        self::assertSame(['accountId' => ['The account cannot be changed. Reverse this transaction and create a new one.']], self::json($client)['errors']);
        $this->requestAs($client, $alice, 'GET', self::uri($id));
        self::assertSame([$account, '12.50'], [self::json($client)['accountId'], self::json($client)['amount']]);
        self::assertSame([], self::auditedChanges($id));
    }

    #[DataProvider('lockedTransactions')]
    public function testLockedTransactionsCannotBeEdited(string $set, string $detail): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));
        // ainda não há endpoints para transferências nem estornos
        self::getContainer()->get(Connection::class)->executeStatement("UPDATE transaction SET $set WHERE id = ?", [$id]);

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['description' => 'Outra']);

        self::assertProblem($client, 422, $detail);
        self::assertSame([], self::auditedChanges($id));
    }

    /** @return iterable<string, array{string, string}> */
    public static function lockedTransactions(): iterable
    {
        yield 'incoming leg' => ["type = 'TRANSFER_IN', category_id = NULL", 'Transfer legs are edited through the transfer.'];
        yield 'outgoing leg' => ["type = 'TRANSFER_OUT', category_id = NULL", 'Transfer legs are edited through the transfer.'];
        yield 'reversed' => ["status = 'REVERSED'", 'Reversed transactions cannot be edited.'];
    }

    public function testInvalidCategoriesAreRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));
        $income = $this->createCategory($client, $alice, 'Salário', 'INCOME');
        $archived = $this->createCategory($client, $alice, 'Antiga');
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$archived/archive");
        $foreign = $this->createCategory($client, $bob, 'Lazer');

        foreach ([
            [$income, 422, 'Category kind does not match transaction type.'],
            [$archived, 422, 'Category is archived.'],
            [$foreign, 404, 'Category not found.'],
        ] as [$category, $status, $detail]) {
            $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['categoryId' => $category]);
            self::assertProblem($client, $status, $detail);
        }
        self::assertSame([], self::auditedChanges($id));
    }

    public function testKeepingAnArchivedCategoryIsAllowed(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Casa');
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $category);
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$category/archive");

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['categoryId' => $category, 'amount' => '20.00']);

        self::assertResponseStatusCodeSame(200);
        self::assertSame([['amount' => ['from' => '12.50', 'to' => '20.00']]], self::auditedChanges($id));
    }

    /** @param array<string, string> $payload */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadReturns422(array $payload): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), $payload);

        self::assertResponseStatusCodeSame(422);
        self::assertSame([], self::auditedChanges($id));
    }

    /** @return iterable<string, array{array<string, string>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'zero amount' => [['amount' => '0']];
        yield 'negative amount' => [['amount' => '-5.00']];
        yield 'too many decimals' => [['amount' => '12.345']];
        yield 'amount with a trailing newline' => [['amount' => "12.34\n"]];
        yield 'empty amount' => [['amount' => '']];
        yield 'invalid date' => [['date' => '2026-02-30']];
        yield 'empty date' => [['date' => '']];
        yield 'malformed category' => [['categoryId' => 'abc']];
        yield 'empty category' => [['categoryId' => '']];
        yield 'description too long' => [['description' => str_repeat('a', 256)]];
    }

    public function testOtherUserCannotEdit(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->assertNotVisibleToOtherUser($client, 'PATCH', self::uri($id), ['amount' => '20.00']);

        $this->requestAs($client, $alice, 'GET', self::uri($id));
        self::assertSame('12.50', self::json($client)['amount']);
        self::assertSame([], self::auditedChanges($id));
    }
}
