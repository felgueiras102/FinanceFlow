<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\DriverException;
use PHPUnit\Framework\Attributes\DataProvider;

final class TransactionControllerTest extends LedgerTestCase
{
    private const URI = '/api/v1/transactions';

    /** @return array<string, string> */
    private static function payload(string $accountId, string $categoryId): array
    {
        return ['type' => 'EXPENSE', 'accountId' => $accountId, 'categoryId' => $categoryId,
            'amount' => '12.5', 'date' => '2026-03-01', 'description' => ' Supermercado '];
    }

    public function testCreateAndShow(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');

        $this->requestAs($client, $alice, 'POST', self::URI, self::payload($account, $category));
        self::assertResponseStatusCodeSame(201);
        $created = self::json($client);
        self::assertIsString($created['id']);
        self::assertSame([
            'id' => $created['id'],
            'type' => 'EXPENSE',
            'accountId' => $account,
            'categoryId' => $category,
            'amount' => '12.50',
            'currency' => 'EUR',
            'date' => '2026-03-01',
            'description' => 'Supermercado',
            'status' => 'CONFIRMED',
            'reversalOfId' => null,
            'transferId' => null,
            'origin' => 'MANUAL',
            'counterpartAccountId' => null,
        ], $created);

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$created['id']);
        self::assertResponseIsSuccessful();
        self::assertSame($created, self::json($client));
    }

    public function testIncomeIsAccepted(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $payload = self::payload($this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Salário', 'INCOME'));

        $this->requestAs($client, $alice, 'POST', self::URI, [...$payload, 'type' => 'INCOME']);

        self::assertResponseStatusCodeSame(201);
        self::assertSame('INCOME', self::json($client)['type']);
    }

    public function testArchivedAccountIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$account/archive");

        $this->requestAs($client, $alice, 'POST', self::URI, self::payload($account, $category));

        self::assertProblem($client, 422, 'Account is archived.');
    }

    public function testArchivedCategoryIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$category/archive");

        $this->requestAs($client, $alice, 'POST', self::URI, self::payload($account, $category));

        self::assertProblem($client, 422, 'Category is archived.');
    }

    public function testIncompatibleCategoryIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $payload = self::payload($this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Salário', 'INCOME'));

        $this->requestAs($client, $alice, 'POST', self::URI, $payload);

        self::assertProblem($client, 422, 'Category kind does not match transaction type.');
    }

    /** @param array<string, string> $overrides */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadReturns422(array $overrides): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $payload = self::payload($this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->requestAs($client, $alice, 'POST', self::URI, [...$payload, ...$overrides]);

        self::assertResponseStatusCodeSame(422);
    }

    /** @return iterable<string, array{array<string, string>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'negative amount' => [['amount' => '-5.00']];
        yield 'zero amount' => [['amount' => '0']];
        yield 'too many decimals' => [['amount' => '12.345']];
        yield 'amount with a trailing newline' => [['amount' => "12.34\n"]];
        yield 'transfer type' => [['type' => 'TRANSFER_IN']];
        yield 'invalid date' => [['date' => '2026-02-30']];
        yield 'empty account' => [['accountId' => '']];
        yield 'malformed category' => [['categoryId' => 'abc']];
        yield 'description too long' => [['description' => str_repeat('a', 256)]];
    }

    public function testResourcesOfAnotherUserReturn404(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $transaction = $this->createExpense($client, $alice, $account, $category);

        $this->assertNotVisibleToOtherUser($client, 'GET', self::URI.'/'.$transaction);

        $this->requestAs($client, $bob, 'POST', self::URI, self::payload($account, $this->createCategory($client, $bob, 'Casa')));
        self::assertProblem($client, 404, 'Account not found.');

        $this->requestAs($client, $bob, 'POST', self::URI, self::payload($this->createAccount($client, $bob), $category));
        self::assertProblem($client, 404, 'Category not found.');
    }

    public function testBaseCurrencyIsLockedOnlyForUsersWithTransactions(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->requestAs($client, $alice, 'PATCH', '/api/v1/me', ['baseCurrency' => 'USD']);
        self::assertResponseStatusCodeSame(422);

        $this->requestAs($client, $bob, 'PATCH', '/api/v1/me', ['baseCurrency' => 'USD']);
        self::assertResponseIsSuccessful();
    }

    public function testDatabaseRejectsNonPositiveAmount(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->expectException(DriverException::class);
        $this->expectExceptionMessage('chk_transaction_amount_positive');
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE transaction SET amount = 0 WHERE id = ?', [$id]);
    }
}
