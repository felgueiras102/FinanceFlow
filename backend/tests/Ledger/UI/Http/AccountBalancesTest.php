<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Infrastructure\AccountBalances;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Uid\Uuid;

final class AccountBalancesTest extends LedgerTestCase
{
    /** @return array<string, mixed> saldo por id de conta, como a lista o devolve */
    private function listedBalances(KernelBrowser $client, User $user, string $query = ''): array
    {
        $this->requestAs($client, $user, 'GET', '/api/v1/accounts'.$query);
        self::assertResponseIsSuccessful();
        $balances = [];
        foreach (self::json($client) as $account) {
            self::assertIsArray($account);
            self::assertIsString($account['id']);
            $balances[$account['id']] = $account['balance'];
        }

        return $balances;
    }

    /**
     * Conta A (abertura 1000.00) e B (0.00):
     * despesa 200.00 em A (05/01), rendimento 50.00 em A (10/01), transferência 300.00 A → B (15/01)
     * e estorno da despesa (hoje).
     *
     * @return array{string, string}
     */
    private function scenario(KernelBrowser $client, User $user): array
    {
        $a = $this->createAccount($client, $user, ['openingBalance' => '1000.00']);
        $b = $this->createAccount($client, $user);
        $expense = $this->createExpense($client, $user, $a, $this->createCategory($client, $user, 'Casa'), ['amount' => '200.00', 'date' => '2026-01-05']);
        $this->createExpense($client, $user, $a, $this->createCategory($client, $user, 'Salário', 'INCOME'), ['type' => 'INCOME', 'amount' => '50.00', 'date' => '2026-01-10']);
        $this->createTransfer($client, $user, $a, $b, ['amount' => '300.00', 'date' => '2026-01-15']);
        $this->requestAs($client, $user, 'POST', "/api/v1/transactions/$expense/reversal");
        self::assertResponseStatusCodeSame(201);

        return [$a, $b];
    }

    public function testServiceSumsIncomeExpensesTransfersAndReversals(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        [$a, $b] = $this->scenario($client, $alice);

        $balances = self::getContainer()->get(AccountBalances::class);
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $accountA = $em->find(Account::class, Uuid::fromString($a));
        $accountB = $em->find(Account::class, Uuid::fromString($b));
        self::assertNotNull($accountA);
        self::assertNotNull($accountB);

        self::assertSame('750.00', (string) $balances->for($accountA)->getAmount());
        self::assertSame('300.00', (string) $balances->for($accountB)->getAmount());
        // asOf é inclusivo: conta as transações desse dia
        self::assertSame('850.00', (string) $balances->for($accountA, new \DateTimeImmutable('2026-01-10'))->getAmount());
        self::assertSame('800.00', (string) $balances->for($accountA, new \DateTimeImmutable('2026-01-09'))->getAmount());
        self::assertSame('0.00', (string) $balances->for($accountB, new \DateTimeImmutable('2026-01-14'))->getAmount());
        self::assertSame('1050.00', (string) $balances->totalFor($alice)->getAmount());
        self::assertSame('EUR', $balances->totalFor($alice)->getCurrency()->getCurrencyCode());
        self::assertEquals([$a => '750.00', $b => '300.00'], array_map(static fn ($m): string => (string) $m->getAmount(), $balances->forUser($alice)));
    }

    public function testBalanceIsReturnedByTheAccountEndpoints(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        [$a, $b] = $this->scenario($client, $alice);
        $empty = $this->createAccount($client, $alice, ['openingBalance' => '-250.50']);

        self::assertEquals([$a => '750.00', $b => '300.00', $empty => '-250.50'], $this->listedBalances($client, $alice));
        self::assertEquals([$a => '850.00', $b => '0.00', $empty => '-250.50'], $this->listedBalances($client, $alice, '?asOf=2026-01-10'));

        $this->requestAs($client, $alice, 'GET', "/api/v1/accounts/$a");
        self::assertSame('750.00', self::json($client)['balance']);
        $this->requestAs($client, $alice, 'GET', "/api/v1/accounts/$a?asOf=2026-01-15");
        self::assertSame('550.00', self::json($client)['balance']);

        $this->requestAs($client, $alice, 'PATCH', "/api/v1/accounts/$a", ['name' => 'Principal']);
        self::assertSame('750.00', self::json($client)['balance']);
    }

    public function testTransferReversalCancelsOut(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice, ['openingBalance' => '100.00']);
        $b = $this->createAccount($client, $alice);
        $id = $this->createTransfer($client, $alice, $a, $b, ['amount' => '40.00']);
        self::assertEquals([$a => '60.00', $b => '40.00'], $this->listedBalances($client, $alice));

        $this->requestAs($client, $alice, 'POST', "/api/v1/transfers/$id/reversal");

        self::assertEquals([$a => '100.00', $b => '0.00'], $this->listedBalances($client, $alice));
    }

    public function testArchivedAccountsKeepTheirBalance(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice, ['openingBalance' => '10.00']);
        $this->createExpense($client, $alice, $a, $this->createCategory($client, $alice, 'Casa'), ['amount' => '2.50']);
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$a/archive");

        self::assertEquals([], $this->listedBalances($client, $alice));
        self::assertEquals([$a => '7.50'], $this->listedBalances($client, $alice, '?includeArchived=true'));
    }

    #[DataProvider('invalidDates')]
    public function testInvalidAsOfReturns422(string $asOf): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);

        foreach (['/api/v1/accounts', "/api/v1/accounts/$a"] as $uri) {
            $this->requestAs($client, $alice, 'GET', $uri.'?asOf='.rawurlencode($asOf));
            self::assertProblem($client, 422, 'asOf must be a date in YYYY-MM-DD format.');
        }
    }

    /** @return iterable<string, array{string}> */
    public static function invalidDates(): iterable
    {
        yield 'month 13' => ['2026-13-01'];
        yield 'day 30 of February' => ['2026-02-30'];
        yield 'words' => ['ontem'];
        yield 'with time' => ['2026-01-10T00:00:00'];
        yield 'empty' => [''];
    }

    public function testOtherUsersDoNotSeeTheBalances(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        [$a] = $this->scenario($client, $alice);
        $bob = $this->createUser();
        $bobs = $this->createAccount($client, $bob, ['openingBalance' => '5.00']);

        self::assertEquals([$bobs => '5.00'], $this->listedBalances($client, $bob));
        $this->assertNotVisibleToOtherUser($client, 'GET', "/api/v1/accounts/$a?asOf=2026-01-10");
    }

    public function testBalanceIsZeroBeforeTheAccountWasOpened(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingBalance' => '500.00', 'openingDate' => '2026-06-15']);

        self::assertEquals([$account => '0.00'], $this->listedBalances($client, $alice, '?asOf=2026-06-14'));
        self::assertEquals([$account => '500.00'], $this->listedBalances($client, $alice, '?asOf=2026-06-15'));
        self::assertEquals([$account => '500.00'], $this->listedBalances($client, $alice));
    }

    public function testYearZeroAsOfReturns422(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'GET', '/api/v1/accounts?asOf=0000-01-01');
        self::assertResponseStatusCodeSame(422);
        $this->requestAs($client, $alice, 'GET', '/api/v1/accounts?includeArchived=talvez');
        self::assertResponseStatusCodeSame(422);
    }

    /** O saldo é o de hoje: uma despesa marcada para o futuro ainda não saiu da conta. */
    public function testFutureTransactionsDoNotCountInTheCurrentBalance(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingBalance' => '500.00']);
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->createExpense($client, $alice, $account, $category, ['amount' => '100.00', 'date' => '2026-02-01']);
        $this->createExpense($client, $alice, $account, $category, ['amount' => '50.00', 'date' => '2099-01-01']);

        self::assertEquals([$account => '400.00'], $this->listedBalances($client, $alice));
        self::assertEquals([$account => '350.00'], $this->listedBalances($client, $alice, '?asOf=2099-01-01'));

        $this->requestAs($client, $alice, 'GET', "/api/v1/accounts/$account");
        $shown = self::json($client);
        self::assertSame(['400.00', '400.00', 2, '2026-02-01'], [$shown['balance'], $shown['available'], $shown['transactionCount'], $shown['lastTransactionDate']]);

        $this->requestAs($client, $alice, 'GET', '/api/v1/dashboard');
        self::assertSame('400.00', self::json($client)['totalBalance']);
    }
}
