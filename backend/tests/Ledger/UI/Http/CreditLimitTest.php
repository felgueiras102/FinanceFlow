<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** Limite de crédito dos cartões (#88): opcional, informativo e fora das contas do saldo. */
final class CreditLimitTest extends LedgerTestCase
{
    private const URI = '/api/v1/accounts';

    /** @param array<string, string> $overrides */
    private function createCard(KernelBrowser $client, User $owner, array $overrides = []): string
    {
        return $this->createAccount($client, $owner, ['name' => 'Cartão', 'type' => 'CREDIT_CARD', 'creditLimit' => '1500.00', ...$overrides]);
    }

    /** @return array<mixed> */
    private function show(KernelBrowser $client, User $owner, string $id): array
    {
        $this->requestAs($client, $owner, 'GET', self::URI.'/'.$id);
        self::assertResponseIsSuccessful();

        return self::json($client);
    }

    /**
     * @param array<mixed> $account
     *
     * @return array{creditLimit: mixed, creditUsed: mixed, creditAvailable: mixed}
     */
    private static function credit(array $account): array
    {
        return [
            'creditLimit' => $account['creditLimit'],
            'creditUsed' => $account['creditUsed'],
            'creditAvailable' => $account['creditAvailable'],
        ];
    }

    /** @param array<mixed> $problem */
    private static function assertFieldError(array $problem, string $message): void
    {
        self::assertSame(['creditLimit' => [$message]], $problem['errors'] ?? null);
    }

    public function testOnlyCreditCardsHaveALimit(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'POST', self::URI, [
            'name' => 'Conta', 'type' => 'CHECKING', 'openingDate' => '2026-01-01', 'creditLimit' => '1500.00',
        ]);
        self::assertResponseStatusCodeSame(422);
        self::assertFieldError(self::json($client), 'Only credit cards have a credit limit.');

        // na edição também, mesmo sem mudar o tipo: aí é a entidade que recusa
        $checking = $this->createAccount($client, $alice);
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$checking, ['creditLimit' => '1500.00']);
        self::assertProblem($client, 422, 'Only credit cards have a credit limit.');
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$checking, ['type' => 'SAVINGS', 'creditLimit' => '1500.00']);
        self::assertResponseStatusCodeSame(422);
        self::assertFieldError(self::json($client), 'Only credit cards have a credit limit.');
        self::assertNull($this->show($client, $alice, $checking)['creditLimit']);
    }

    public function testAccountsWithoutALimitShowNoCreditFields(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice, ['type' => 'CREDIT_CARD', 'openingBalance' => '-50.00']);

        self::assertSame(
            ['creditLimit' => null, 'creditUsed' => null, 'creditAvailable' => null],
            self::credit($this->show($client, $alice, $id)),
        );
    }

    public function testUsedAndAvailableComeFromTheBalance(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $card = $this->createCard($client, $alice);
        self::assertSame(
            ['creditLimit' => '1500.00', 'creditUsed' => '0.00', 'creditAvailable' => '1500.00'],
            self::credit(self::json($client)),
        );

        $this->createExpense($client, $alice, $card, $this->createCategory($client, $alice, 'Compras'), ['amount' => '412.80']);

        $account = $this->show($client, $alice, $card);
        self::assertSame('-412.80', $account['balance']);
        self::assertSame(
            ['creditLimit' => '1500.00', 'creditUsed' => '412.80', 'creditAvailable' => '1087.20'],
            self::credit($account),
        );
    }

    public function testOverpaidCardUsesNothing(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $card = $this->createCard($client, $alice, ['openingBalance' => '20.00']);

        self::assertSame(
            ['creditLimit' => '1500.00', 'creditUsed' => '0.00', 'creditAvailable' => '1500.00'],
            self::credit($this->show($client, $alice, $card)),
        );
    }

    public function testGoingOverTheLimitIsAllowed(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $card = $this->createCard($client, $alice);

        $this->createExpense($client, $alice, $card, $this->createCategory($client, $alice, 'Viagem'), ['amount' => '1600.00']);

        self::assertSame(
            ['creditLimit' => '1500.00', 'creditUsed' => '1600.00', 'creditAvailable' => '-100.00'],
            self::credit($this->show($client, $alice, $card)),
        );
    }

    public function testTheLimitIsNotMoney(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $this->createAccount($client, $alice, ['openingBalance' => '1000.00']);
        $this->createCard($client, $alice, ['openingBalance' => '-200.00']);

        $this->requestAs($client, $alice, 'GET', self::URI);
        $balances = array_column(self::json($client), 'balance');

        self::assertEqualsCanonicalizing(['1000.00', '-200.00'], $balances);
    }

    public function testPatchSetsChangesAndRemovesTheLimit(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $card = $this->createAccount($client, $alice, ['type' => 'CREDIT_CARD']);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['creditLimit' => '2000']);
        self::assertResponseIsSuccessful();
        self::assertSame('2000.00', self::json($client)['creditLimit']);

        // sem o campo, o limite não muda
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['name' => 'Visa']);
        self::assertSame('2000.00', self::json($client)['creditLimit']);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['creditLimit' => '']);
        self::assertResponseIsSuccessful();
        self::assertSame(
            ['creditLimit' => null, 'creditUsed' => null, 'creditAvailable' => null],
            self::credit($this->show($client, $alice, $card)),
        );
    }

    public function testChangingTheTypeClearsTheLimit(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $card = $this->createCard($client, $alice);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['type' => 'CASH']);

        self::assertResponseIsSuccessful();
        self::assertNull($this->show($client, $alice, $card)['creditLimit']);
    }

    public function testTheTypeAndTheLimitChangeInOneRequest(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $checking = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$checking, ['type' => 'CREDIT_CARD', 'creditLimit' => '750.50']);

        self::assertResponseIsSuccessful();
        self::assertSame(['CREDIT_CARD', '750.50'], [self::json($client)['type'], self::json($client)['creditLimit']]);
    }

    #[DataProvider('invalidLimits')]
    public function testInvalidLimitsAreRejected(string $method, string $limit): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        if ('POST' === $method) {
            $this->requestAs($client, $alice, 'POST', self::URI, [
                'name' => 'Cartão', 'type' => 'CREDIT_CARD', 'openingDate' => '2026-01-01', 'creditLimit' => $limit,
            ]);
        } else {
            $card = $this->createAccount($client, $alice, ['type' => 'CREDIT_CARD']);
            $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['creditLimit' => $limit]);
        }

        self::assertResponseStatusCodeSame(422);
        $errors = self::json($client)['errors'] ?? [];
        self::assertIsArray($errors);
        self::assertArrayHasKey('creditLimit', $errors);
    }

    /** @return iterable<string, array{string, string}> */
    public static function invalidLimits(): iterable
    {
        foreach (['POST', 'PATCH'] as $method) {
            yield "$method zero" => [$method, '0.00'];
            yield "$method negative" => [$method, '-100'];
            yield "$method comma" => [$method, '1500,00'];
            yield "$method too many decimals" => [$method, '10.123'];
        }
        yield 'POST empty' => ['POST', ''];
    }

    /** O iene não tem casas decimais: é um valor inválido, não um erro do servidor. */
    public function testTooManyDecimalsForTheCurrencyReturn422(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $this->requestAs($client, $alice, 'PATCH', '/api/v1/me', ['baseCurrency' => 'JPY']);
        self::assertResponseIsSuccessful();

        $this->requestAs($client, $alice, 'POST', self::URI, [
            'name' => 'Cartão', 'type' => 'CREDIT_CARD', 'openingDate' => '2026-01-01', 'creditLimit' => '1500.50',
        ]);
        self::assertResponseStatusCodeSame(422);

        $card = $this->createCard($client, $alice, ['creditLimit' => '1500', 'openingBalance' => '0']);
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$card, ['creditLimit' => '1500.50']);
        self::assertResponseStatusCodeSame(422);
    }

    public function testEmptyOpeningBalanceReturns422(): void
    {
        $client = static::createClient();
        $this->requestAs($client, $this->createUser(), 'POST', self::URI, [
            'name' => 'Conta', 'type' => 'CHECKING', 'openingDate' => '2026-01-01', 'openingBalance' => '',
        ]);

        self::assertResponseStatusCodeSame(422);
        self::assertArrayHasKey('openingBalance', (array) self::json($client)['errors']);
    }
}
