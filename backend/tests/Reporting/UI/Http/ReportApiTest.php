<?php

declare(strict_types=1);

namespace App\Tests\Reporting\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Doctrine\DBAL\Connection;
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

    /** @return array{main: string, salary: string, casa: string, renda: string, lazer: string} os ids da Alice */
    private function scenario(): array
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

        return ['main' => $main, 'salary' => $salary, 'casa' => $casa, 'renda' => $renda, 'lazer' => $lazer];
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

    public function testCategoriesAddChildrenToTheirParent(): void
    {
        $ids = $this->scenario();

        // novembro: Casa = 200,00 diretos + 100,00 da Renda; total 300,00
        self::assertSame([
            'type' => 'EXPENSE',
            'currency' => 'EUR',
            'period' => ['from' => '2026-11-01', 'to' => '2026-11-30'],
            'total' => '300.00',
            'items' => [
                ['categoryId' => $ids['casa'], 'name' => 'Casa', 'total' => '300.00', 'percent' => '100.0', 'children' => [
                    ['categoryId' => $ids['renda'], 'name' => 'Renda', 'total' => '100.00', 'percent' => '33.3'],   // 100 / 300
                ]],
            ],
        ], $this->get('/api/v1/reports/categories?from=2026-11-01&to=2026-11-30&type=EXPENSE'));
    }

    public function testCategoriesAreSortedByTotalAndExcludeTransfersAndReversals(): void
    {
        $ids = $this->scenario();
        $c = $this->client;
        $agua = $this->createCategory($c, $this->alice, 'Água', parentId: $ids['casa']);
        $transportes = $this->createCategory($c, $this->alice, 'Transportes');
        $this->createExpense($c, $this->alice, $ids['main'], $agua, ['amount' => '30.00', 'date' => '2026-12-12']);
        $this->createExpense($c, $this->alice, $ids['main'], $transportes, ['amount' => '150.00', 'date' => '2026-12-13']);
        $this->createExpense($c, $this->alice, $ids['main'], $ids['lazer'], ['amount' => '150.00', 'date' => '2026-12-14']);

        // dezembro: Renda 450 + Água 30 (Casa sem diretos = 480), Lazer 150 (o estorno dos 80 não conta),
        // Transportes 150; a transferência de 500 e os 999 do Bob não contam. Total 780,00.
        // Casa 480/780 = 61.54 → 61.5; Renda 450/780 = 57.69 → 57.7; Água 30/780 = 3.85 → 3.8; 150/780 = 19.23 → 19.2
        self::assertSame([
            'type' => 'EXPENSE',
            'currency' => 'EUR',
            'period' => ['from' => '2026-12-01', 'to' => '2026-12-31'],
            'total' => '780.00',
            'items' => [
                ['categoryId' => $ids['casa'], 'name' => 'Casa', 'total' => '480.00', 'percent' => '61.5', 'children' => [
                    ['categoryId' => $ids['renda'], 'name' => 'Renda', 'total' => '450.00', 'percent' => '57.7'],
                    ['categoryId' => $agua, 'name' => 'Água', 'total' => '30.00', 'percent' => '3.8'],
                ]],
                // empate no total: por nome
                ['categoryId' => $ids['lazer'], 'name' => 'Lazer', 'total' => '150.00', 'percent' => '19.2', 'children' => []],
                ['categoryId' => $transportes, 'name' => 'Transportes', 'total' => '150.00', 'percent' => '19.2', 'children' => []],
            ],
        ], $this->get('/api/v1/reports/categories?from=2026-12-01&to=2026-12-31'));
    }

    public function testCategoriesPercentRoundsHalfUp(): void
    {
        $ids = $this->scenario();
        $this->createExpense($this->client, $this->alice, $ids['main'], $ids['lazer'], ['amount' => '150.00', 'date' => '2026-11-25']);

        // novembro: Casa 300 (200 + Renda 100), Lazer 150; total 450. 300/450 = 66.67 → 66.7; 100/450 = 22.22 → 22.2; 150/450 = 33.33 → 33.3
        $report = $this->get('/api/v1/reports/categories?from=2026-11-01&to=2026-11-30');

        self::assertSame('450.00', $report['total']);
        self::assertSame([
            ['categoryId' => $ids['casa'], 'name' => 'Casa', 'total' => '300.00', 'percent' => '66.7', 'children' => [
                ['categoryId' => $ids['renda'], 'name' => 'Renda', 'total' => '100.00', 'percent' => '22.2'],
            ]],
            ['categoryId' => $ids['lazer'], 'name' => 'Lazer', 'total' => '150.00', 'percent' => '33.3', 'children' => []],
        ], $report['items']);
    }

    public function testCategoriesIncludeUncategorizedTransactionsSoTheTotalMatchesTheSummary(): void
    {
        $ids = $this->scenario();
        // uma despesa sem categoria, como as que vêm da importação de CSV
        $uncategorized = $this->createExpense($this->client, $this->alice, $ids['main'], $ids['lazer'], ['amount' => '120.00', 'date' => '2026-11-25']);
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE transaction SET category_id = NULL WHERE id = ?', [$uncategorized]);

        // novembro: Casa 300 (200 + Renda 100), sem categoria 120; total 420. 300/420 = 71.43 → 71.4; 100/420 = 23.81 → 23.8; 120/420 = 28.57 → 28.6
        $report = $this->get('/api/v1/reports/categories?from=2026-11-01&to=2026-11-30');

        self::assertSame('420.00', $report['total']);
        // o total das categorias bate certo com o KPI "Despesas" do resumo
        self::assertSame(['income' => '1000.00', 'expense' => '420.00', 'net' => '580.00'], $this->get('/api/v1/reports/summary?from=2026-11-01&to=2026-11-30')['current']);
        self::assertSame([
            ['categoryId' => $ids['casa'], 'name' => 'Casa', 'total' => '300.00', 'percent' => '71.4', 'children' => [
                ['categoryId' => $ids['renda'], 'name' => 'Renda', 'total' => '100.00', 'percent' => '23.8'],
            ]],
            ['categoryId' => null, 'name' => null, 'total' => '120.00', 'percent' => '28.6', 'children' => []],
        ], $report['items']);
    }

    public function testIncomeCategories(): void
    {
        $ids = $this->scenario();

        self::assertSame([
            'type' => 'INCOME',
            'currency' => 'EUR',
            'period' => ['from' => '2026-11-01', 'to' => '2026-12-31'],
            'total' => '2200.00',
            'items' => [
                ['categoryId' => $ids['salary'], 'name' => 'Salário', 'total' => '2200.00', 'percent' => '100.0', 'children' => []],
            ],
        ], $this->get('/api/v1/reports/categories?from=2026-11-01&to=2026-12-31&type=INCOME'));
    }

    public function testCategoriesDefaultToExpensesOfTheCurrentMonth(): void
    {
        $ids = $this->scenario();

        $report = $this->get('/api/v1/reports/categories');

        self::assertSame('EXPENSE', $report['type']);
        self::assertSame(['from' => '2026-12-01', 'to' => '2026-12-31'], $report['period']);
        self::assertSame('450.00', $report['total']);
        self::assertSame([$ids['casa']], array_column((array) $report['items'], 'categoryId'));
    }

    public function testCategoriesOnlyShowTheUsersOwnData(): void
    {
        $this->scenario();

        $bob = $this->get('/api/v1/reports/categories?from=2026-12-01&to=2026-12-31', $this->bob);
        self::assertSame('999.00', $bob['total']);
        $bobItems = (array) $bob['items'];
        self::assertSame(['Casa'], array_column($bobItems, 'name'));
        self::assertSame(['999.00'], array_column($bobItems, 'total'));
        self::assertSame(['100.0'], array_column($bobItems, 'percent'));

        self::assertSame([
            'type' => 'EXPENSE',
            'currency' => 'EUR',
            'period' => ['from' => '2026-12-01', 'to' => '2026-12-31'],
            'total' => '0.00',
            'items' => [],
        ], $this->get('/api/v1/reports/categories?from=2026-12-01&to=2026-12-31', $this->createUser()));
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
        yield 'tipo inválido' => ['/api/v1/reports/categories?type=TRANSFER_OUT', 'type'];
        yield 'tipo em minúsculas' => ['/api/v1/reports/categories?type=expense', 'type'];
        yield 'categorias com from depois de to' => ['/api/v1/reports/categories?from=2026-12-31&to=2026-12-01', 'to'];
    }

    public function testLongestAllowedPeriods(): void
    {
        self::assertCount(60, (array) $this->get('/api/v1/reports/cashflow?from=2022-01-01&to=2026-12-31')['items']);
        self::assertCount(53, (array) $this->get('/api/v1/reports/cashflow?from=2026-01-01&to=2026-12-31&granularity=week')['items']);
    }

    public function testEmptyOrVeryOldDatesReturn422(): void
    {
        foreach (['/api/v1/dashboard', '/api/v1/reports/summary', '/api/v1/reports/cashflow', '/api/v1/reports/categories'] as $uri) {
            foreach (['from=&to=', 'from=0001-01-01&to=0001-01-31'] as $query) {
                $this->requestAs($this->client, $this->alice, 'GET', "$uri?$query");
                self::assertResponseStatusCodeSame(422, "$uri?$query");
            }
        }
    }
}
