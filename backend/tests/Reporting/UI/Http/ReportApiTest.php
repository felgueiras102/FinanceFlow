<?php

declare(strict_types=1);

namespace App\Tests\Reporting\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;

/**
 * Valores calculados à mão. Cenário da Alice:
 *
 * | Data       | Movimento                                  | Conta?                    |
 * | 2026-11-05 | Salário 1000,00                            | sim (nov, INCOME)         |
 * | 2026-11-10 | Despesa 200,00 em Casa                     | sim                       |
 * | 2026-11-20 | Despesa 100,00 em Renda (filha de Casa)    | sim                       |
 * | 2026-12-05 | Salário 1200,00                            | sim (dez)                 |
 * | 2026-12-08 | Despesa 450,00 em Renda                    | sim                       |
 * | 2026-12-09 | Despesa 80,00, depois estornada            | não (nem a original nem o estorno) |
 * | 2026-12-10 | Transferência de 500,00 entre contas       | não                       |
 * | 2026-12-11 | Despesa 999,00 do Bob                      | não (outro utilizador)    |
 */
final class ReportApiTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    private KernelBrowser $client;
    private User $alice;
    private User $bob;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        self::mockTime('2026-12-15 12:00:00 UTC');
        $this->alice = $this->createUser();
        $this->bob = $this->createUser();
    }

    private function scenario(): void
    {
        $c = $this->client;
        $main = $this->createAccount($c, $this->alice, ['name' => 'Ordem', 'openingBalance' => '50.00']);
        $savings = $this->createAccount($c, $this->alice, ['name' => 'Poupança']);
        $salary = $this->createCategory($c, $this->alice, 'Salário', 'INCOME');
        $casa = $this->createCategory($c, $this->alice, 'Casa');
        $renda = $this->createCategory($c, $this->alice, 'Renda', parentId: $casa);
        $lazer = $this->createCategory($c, $this->alice, 'Lazer');

        $this->createExpense($c, $this->alice, $main, $salary, ['type' => 'INCOME', 'amount' => '1000.00', 'date' => '2026-11-05']);
        $this->createExpense($c, $this->alice, $main, $casa, ['amount' => '200.00', 'date' => '2026-11-10']);
        $this->createExpense($c, $this->alice, $main, $renda, ['amount' => '100.00', 'date' => '2026-11-20']);
        $this->createExpense($c, $this->alice, $main, $salary, ['type' => 'INCOME', 'amount' => '1200.00', 'date' => '2026-12-05']);
        $this->createExpense($c, $this->alice, $main, $renda, ['amount' => '450.00', 'date' => '2026-12-08']);
        $reversed = $this->createExpense($c, $this->alice, $main, $lazer, ['amount' => '80.00', 'date' => '2026-12-09']);
        $this->requestAs($c, $this->alice, 'POST', "/api/v1/transactions/$reversed/reversal");
        self::assertResponseStatusCodeSame(201);
        $this->createTransfer($c, $this->alice, $main, $savings, ['amount' => '500.00', 'date' => '2026-12-10']);

        $bobAccount = $this->createAccount($c, $this->bob);
        $this->createExpense($c, $this->bob, $bobAccount, $this->createCategory($c, $this->bob, 'Casa'), ['amount' => '999.00', 'date' => '2026-12-11']);
    }

    /** @return array<mixed> */
    private function get(string $uri, ?User $as = null): array
    {
        $this->requestAs($this->client, $as ?? $this->alice, 'GET', $uri);
        self::assertResponseIsSuccessful();

        return self::json($this->client);
    }

    public function testSummaryComparesWithThePreviousMonth(): void
    {
        $this->scenario();

        self::assertSame([
            'period' => ['from' => '2026-12-01', 'to' => '2026-12-31'],
            'previousPeriod' => ['from' => '2026-11-01', 'to' => '2026-11-30'],
            'currency' => 'EUR',
            'current' => ['income' => '1200.00', 'expense' => '450.00', 'net' => '750.00'],
            'previous' => ['income' => '1000.00', 'expense' => '300.00', 'net' => '700.00'],
            'change' => ['income' => '20.0', 'expense' => '50.0', 'net' => '7.1'],
        ], $this->get('/api/v1/reports/summary?from=2026-12-01&to=2026-12-31'));
    }

    public function testSummaryDefaultsToTheCurrentMonthInTheUserTimezone(): void
    {
        $this->scenario();
        $this->requestAs($this->client, $this->alice, 'PATCH', '/api/v1/me', ['timezone' => 'Pacific/Auckland']);
        self::assertResponseIsSuccessful();

        self::assertSame(['from' => '2026-12-01', 'to' => '2026-12-31'], $this->get('/api/v1/reports/summary')['period']);

        // em UTC ainda é novembro; em Auckland já é dezembro
        self::mockTime('2026-11-30 12:30:00 UTC');
        self::assertSame(['from' => '2026-12-01', 'to' => '2026-12-31'], $this->get('/api/v1/reports/summary')['period']);
    }

    public function testChangeIsNullWhenThePreviousPeriodIsZero(): void
    {
        $this->scenario();

        $summary = $this->get('/api/v1/reports/summary?from=2026-11-01&to=2026-11-30');

        self::assertSame(['income' => '0.00', 'expense' => '0.00', 'net' => '0.00'], $summary['previous']);
        self::assertSame(['income' => null, 'expense' => null, 'net' => null], $summary['change']);
    }

    public function testPartialMonthIsComparedWithTheSameNumberOfDays(): void
    {
        $this->scenario();

        $summary = $this->get('/api/v1/reports/summary?from=2026-12-01&to=2026-12-15');

        self::assertSame(['from' => '2026-11-16', 'to' => '2026-11-30'], $summary['previousPeriod']);
        self::assertSame(['income' => '1200.00', 'expense' => '450.00', 'net' => '750.00'], $summary['current']);
        self::assertSame(['income' => '0.00', 'expense' => '100.00', 'net' => '-100.00'], $summary['previous']);
        // calculada sobre o valor com sinal: (750 − (−100)) × 100 / (−100)
        self::assertSame(['income' => null, 'expense' => '350.0', 'net' => '-850.0'], $summary['change']);
    }

    public function testMonthlyCashflowHasNoGaps(): void
    {
        $this->scenario();

        self::assertSame([
            'granularity' => 'month',
            'currency' => 'EUR',
            'period' => ['from' => '2026-10-01', 'to' => '2026-12-31'],
            'items' => [
                ['period' => '2026-10-01', 'income' => '0.00', 'expense' => '0.00', 'net' => '0.00'],
                ['period' => '2026-11-01', 'income' => '1000.00', 'expense' => '300.00', 'net' => '700.00'],
                ['period' => '2026-12-01', 'income' => '1200.00', 'expense' => '450.00', 'net' => '750.00'],
            ],
        ], $this->get('/api/v1/reports/cashflow?from=2026-10-01&to=2026-12-31&granularity=month'));
    }

    public function testSixMonthCashflowAlwaysHasSixPoints(): void
    {
        $this->scenario();

        $items = (array) $this->get('/api/v1/reports/cashflow?from=2026-07-01&to=2026-12-31')['items'];

        self::assertSame(['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'], array_column($items, 'period'));
        self::assertSame(['0.00', '0.00', '0.00', '0.00', '1000.00', '1200.00'], array_column($items, 'income'));
    }

    public function testCashflowOnlyCountsDatesInsideThePeriod(): void
    {
        $this->scenario();

        // o balde de novembro começa a 1, mas só entram as datas a partir de 15
        self::assertSame([
            ['period' => '2026-11-01', 'income' => '0.00', 'expense' => '100.00', 'net' => '-100.00'],
            ['period' => '2026-12-01', 'income' => '1200.00', 'expense' => '450.00', 'net' => '750.00'],
        ], $this->get('/api/v1/reports/cashflow?from=2026-11-15&to=2026-12-31')['items']);
    }

    public function testWeeklyCashflowStartsOnMondays(): void
    {
        $this->scenario();

        // 2026-12-01 é uma terça-feira: o 1.º balde começa na segunda, 30 de novembro (sem nada de novembro)
        self::assertSame([
            ['period' => '2026-11-30', 'income' => '1200.00', 'expense' => '0.00', 'net' => '1200.00'],
            ['period' => '2026-12-07', 'income' => '0.00', 'expense' => '450.00', 'net' => '-450.00'],
            ['period' => '2026-12-14', 'income' => '0.00', 'expense' => '0.00', 'net' => '0.00'],
            ['period' => '2026-12-21', 'income' => '0.00', 'expense' => '0.00', 'net' => '0.00'],
            ['period' => '2026-12-28', 'income' => '0.00', 'expense' => '0.00', 'net' => '0.00'],
        ], $this->get('/api/v1/reports/cashflow?from=2026-12-01&to=2026-12-31&granularity=week')['items']);
    }

    public function testOtherUserOnlySeesTheirOwnData(): void
    {
        $this->scenario();

        self::assertSame(['income' => '0.00', 'expense' => '999.00', 'net' => '-999.00'], $this->get('/api/v1/reports/summary?from=2026-12-01&to=2026-12-31', $this->bob)['current']);
        $stranger = $this->createUser();
        self::assertSame(['0.00', '0.00'], array_column((array) $this->get('/api/v1/reports/cashflow?from=2026-11-01&to=2026-12-31', $stranger)['items'], 'expense'));
    }

    #[DataProvider('invalidQueries')]
    public function testInvalidQueriesAreRejected(string $uri, string $field): void
    {
        $this->requestAs($this->client, $this->alice, 'GET', $uri);

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertIsArray(self::json($this->client)['errors']);
        self::assertArrayHasKey($field, self::json($this->client)['errors']);
    }

    /** @return iterable<string, array{string, string}> */
    public static function invalidQueries(): iterable
    {
        yield 'granularidade diária' => ['/api/v1/reports/cashflow?granularity=day', 'granularity'];
        yield 'from depois de to' => ['/api/v1/reports/summary?from=2026-12-31&to=2026-12-01', 'to'];
        yield 'só from' => ['/api/v1/reports/summary?from=2026-12-01', 'to'];
        yield 'só to' => ['/api/v1/reports/cashflow?to=2026-12-01', 'from'];
        yield 'data inválida' => ['/api/v1/reports/summary?from=2026-02-30&to=2026-03-31', 'from'];
        yield 'mais de 5 anos' => ['/api/v1/reports/cashflow?from=2021-01-01&to=2026-01-01', 'to'];
        yield 'semanas por mais de 1 ano' => ['/api/v1/reports/cashflow?from=2026-01-01&to=2027-01-01&granularity=week', 'to'];
    }

    public function testLongestAllowedPeriods(): void
    {
        self::assertCount(60, (array) $this->get('/api/v1/reports/cashflow?from=2022-01-01&to=2026-12-31')['items']);
        self::assertCount(53, (array) $this->get('/api/v1/reports/cashflow?from=2026-01-01&to=2026-12-31&granularity=week')['items']);
    }
}
