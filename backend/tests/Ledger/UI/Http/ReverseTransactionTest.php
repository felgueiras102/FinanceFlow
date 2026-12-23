<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use PHPUnit\Framework\Attributes\DataProvider;

final class ReverseTransactionTest extends LedgerTestCase
{
    private static function uri(string $id): string
    {
        return "/api/v1/transactions/$id/reversal";
    }

    /** Efeito das transações no saldo da conta. */
    private static function balanceOf(string $accountId): mixed
    {
        return self::getContainer()->get(Connection::class)->fetchOne(
            "SELECT COALESCE(SUM(CASE WHEN type IN ('INCOME', 'TRANSFER_IN') THEN amount ELSE -amount END), 0)::numeric(19, 2) FROM transaction WHERE account_id = ?", [$accountId]);
    }

    private static function countReversalsOf(string $id): mixed
    {
        return self::getContainer()->get(Connection::class)->fetchOne('SELECT COUNT(*) FROM transaction WHERE reversal_of_id = ?', [$id]);
    }

    #[DataProvider('types')]
    public function testReversalRestoresTheBalanceAndHappensOnlyOnce(string $type, string $opposite): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa', $type);
        $this->createExpense($client, $alice, $account, $category, ['type' => $type]);
        $before = self::balanceOf($account);
        $id = $this->createExpense($client, $alice, $account, $category, ['type' => $type, 'amount' => '30.00', 'description' => 'Café']);
        self::assertNotSame($before, self::balanceOf($account));

        $this->requestAs($client, $alice, 'POST', self::uri($id));

        self::assertResponseStatusCodeSame(201);
        $reversal = self::json($client);
        self::assertIsString($reversal['id']);
        self::assertSame([
            'id' => $reversal['id'],
            'type' => $opposite,
            'accountId' => $account,
            'categoryId' => $category,
            'amount' => '30.00',
            'currency' => 'EUR',
            'date' => (new \DateTimeImmutable('today', new \DateTimeZone('Europe/Lisbon')))->format('Y-m-d'),
            'description' => 'Estorno: Café',
            'status' => 'CONFIRMED',
            'reversalOfId' => $id,
            'transferId' => null,
            'origin' => 'MANUAL',
            'counterpartAccountId' => null,
        ], $reversal);
        self::assertSame($before, self::balanceOf($account));

        $this->requestAs($client, $alice, 'GET', '/api/v1/transactions/'.$id);
        self::assertSame(['REVERSED', null], [self::json($client)['status'], self::json($client)['reversalOfId']]);

        $this->requestAs($client, $alice, 'POST', self::uri($id));
        self::assertProblem($client, 409, 'Transaction is already reversed.');
        self::assertSame(1, self::countReversalsOf($id));
        self::assertSame($before, self::balanceOf($account));
    }

    /** @return iterable<string, array{string, string}> */
    public static function types(): iterable
    {
        yield 'expense' => ['EXPENSE', 'INCOME'];
        yield 'income' => ['INCOME', 'EXPENSE'];
    }

    public function testReversalCannotBeReversedOrEdited(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $id = $this->createExpense($client, $alice, $account, $this->createCategory($client, $alice, 'Casa'));
        $this->requestAs($client, $alice, 'POST', self::uri($id));
        $reversal = self::json($client)['id'];
        self::assertIsString($reversal);

        $this->requestAs($client, $alice, 'POST', self::uri($reversal));
        self::assertProblem($client, 422, 'A reversal cannot be reversed.');

        // mudar o valor de qualquer das duas desfazia o acerto do saldo
        foreach ([$id => 'Reversed transactions cannot be edited.', $reversal => 'Reversals cannot be edited.'] as $transaction => $detail) {
            $this->requestAs($client, $alice, 'PATCH', '/api/v1/transactions/'.$transaction, ['amount' => '1.00']);
            self::assertProblem($client, 422, $detail);
        }
        self::assertSame('0.00', self::balanceOf($account));
    }

    public function testWorksWithArchivedAccountAndCategory(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $id = $this->createExpense($client, $alice, $account, $category);
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$account/archive");
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$category/archive");

        $this->requestAs($client, $alice, 'POST', self::uri($id));

        self::assertResponseStatusCodeSame(201);
        self::assertSame('0.00', self::balanceOf($account));
    }

    #[DataProvider('descriptions')]
    public function testDescription(string $original, string $expected): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'), ['description' => $original]);

        $this->requestAs($client, $alice, 'POST', self::uri($id));

        self::assertResponseStatusCodeSame(201);
        self::assertSame($expected, self::json($client)['description']);
    }

    /** @return iterable<string, array{string, string}> */
    public static function descriptions(): iterable
    {
        yield 'empty' => ['', 'Estorno'];
        yield 'too long with the prefix' => [str_repeat('é', 255), 'Estorno: '.str_repeat('é', 246)];
    }

    public function testTransferLegIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $transfer = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        foreach ($this->legsOf($client, $alice, $transfer) as $leg) {
            $this->requestAs($client, $alice, 'POST', self::uri($leg));

            self::assertProblem($client, 422, 'Transfer legs are reversed through the transfer.');
            self::assertSame(0, self::countReversalsOf($leg));
        }
        $this->requestAs($client, $alice, 'GET', '/api/v1/transfers/'.$transfer);
        self::assertSame('CONFIRMED', self::json($client)['status']);
    }

    public function testOtherUserCannotReverse(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        $this->assertNotVisibleToOtherUser($client, 'POST', self::uri($id));

        self::assertSame(0, self::countReversalsOf($id));
        $this->requestAs($client, $alice, 'GET', '/api/v1/transactions/'.$id);
        self::assertSame('CONFIRMED', self::json($client)['status']);
    }

    public function testDatabaseRejectsASecondReversal(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $id = $this->createExpense($client, $alice, $account, $category);
        $other = $this->createExpense($client, $alice, $account, $category);
        $this->requestAs($client, $alice, 'POST', self::uri($id));

        $this->expectException(UniqueConstraintViolationException::class);
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE transaction SET reversal_of_id = ? WHERE id = ?', [$id, $other]);
    }

    public function testReversalIsAudited(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));
        $this->requestAs($client, $alice, 'POST', "/api/v1/transactions/$id/reversal");
        self::assertResponseStatusCodeSame(201);

        $changes = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            "SELECT changes FROM audit_event WHERE action = 'transaction.reversed' AND resource_id = ? AND user_id = ?", [$id, $alice->getId()->toRfc4122()]);
        self::assertCount(1, $changes);
        self::assertIsString($changes[0]);
        self::assertSame(['reversalId' => self::json($client)['id']], json_decode($changes[0], true));
    }
}
