<?php

declare(strict_types=1);

namespace App\Tests\Reporting\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Doctrine\Bundle\DoctrineBundle\DataCollector\DoctrineDataCollector;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;
use Symfony\Component\HttpKernel\Profiler\Profile;

final class DashboardApiTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    private const string URI = '/api/v1/dashboard';

    private KernelBrowser $client;
    private User $alice;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        self::mockTime('2026-12-15 12:00:00 UTC');
        $this->alice = $this->createUser();
    }

    private function createGoal(User $owner, string $name, string $target): string
    {
        $this->requestAs($this->client, $owner, 'POST', '/api/v1/savings-goals', ['name' => $name, 'targetAmount' => $target]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($this->client)['id'];
        self::assertIsString($id);

        return $id;
    }

    private function contribute(User $owner, string $goalId, string $accountId, string $amount): void
    {
        $this->requestAs($this->client, $owner, 'POST', "/api/v1/savings-goals/$goalId/contributions", ['accountId' => $accountId, 'amount' => $amount, 'date' => '2026-12-10']);
        self::assertResponseStatusCodeSame(201);
    }

    private function createBudget(User $owner, string $categoryId, string $limit, string $month = '2026-12'): void
    {
        $this->requestAs($this->client, $owner, 'POST', '/api/v1/budgets', ['categoryId' => $categoryId, 'month' => $month, 'limit' => $limit]);
        self::assertResponseStatusCodeSame(201);
    }

    /** @return array<mixed> */
    private function dashboard(string $query = '', ?User $as = null): array
    {
        $this->requestAs($this->client, $as ?? $this->alice, 'GET', self::URI.$query);
        self::assertResponseIsSuccessful();

        return self::json($this->client);
    }

    /**
     * Rendimento 1000; despesas 200 (Casa) + 50 (Renda, filha de Casa) + 30 (Lazer); uma despesa de
     * 80 estornada; uma transferência; uma despesa de novembro, fora do período.
     *
     * @return array{main: string, goal: string, lazer: string}
     */
    private function scenario(): array
    {
        $c = $this->client;
        $main = $this->createAccount($c, $this->alice, ['name' => 'Conta à ordem', 'openingBalance' => '100.00']);
        $savings = $this->createAccount($c, $this->alice, ['name' => 'Poupança']);
        $salary = $this->createCategory($c, $this->alice, 'Salário', 'INCOME');
        $casa = $this->createCategory($c, $this->alice, 'Casa');
        $renda = $this->createCategory($c, $this->alice, 'Renda', parentId: $casa);
        $lazer = $this->createCategory($c, $this->alice, 'Lazer');

        $this->createExpense($c, $this->alice, $main, $salary, ['type' => 'INCOME', 'amount' => '1000.00', 'date' => '2026-12-01', 'description' => 'Salário']);
        $this->createExpense($c, $this->alice, $main, $casa, ['amount' => '200.00', 'date' => '2026-12-02']);
        $this->createExpense($c, $this->alice, $main, $renda, ['amount' => '50.00', 'date' => '2026-12-03']);
        $this->createExpense($c, $this->alice, $main, $lazer, ['amount' => '30.00', 'date' => '2026-12-04']);
        $reversed = $this->createExpense($c, $this->alice, $main, $lazer, ['amount' => '80.00', 'date' => '2026-12-05', 'description' => 'Concerto']);
        $this->requestAs($c, $this->alice, 'POST', "/api/v1/transactions/$reversed/reversal");
        self::assertResponseStatusCodeSame(201);
        $this->createTransfer($c, $this->alice, $main, $savings, ['amount' => '300.00', 'date' => '2026-12-06']);
        $this->createExpense($c, $this->alice, $main, $casa, ['amount' => '40.00', 'date' => '2026-11-20']);

        $this->createBudget($this->alice, $casa, '300.00');    // 250 → 83 %
        $this->createBudget($this->alice, $lazer, '100.00');   // 30 → 30 %, não está em risco
        $this->createBudget($this->alice, $renda, '50.00');    // 50 → 100 %
        $this->createBudget($this->alice, $lazer, '10.00', '2026-11');   // outro mês

        $goal = $this->createGoal($this->alice, 'Férias', '1000.00');
        $this->contribute($this->alice, $goal, $main, '400.00');
        $cancelled = $this->createGoal($this->alice, 'Carro', '5000.00');
        $this->requestAs($c, $this->alice, 'DELETE', "/api/v1/savings-goals/$cancelled");

        return ['main' => $main, 'goal' => $goal, 'lazer' => $lazer];
    }

    public function testValuesCalculatedByHand(): void
    {
        $ids = $this->scenario();

        $dashboard = $this->dashboard();

        self::assertSame(['from' => '2026-12-01', 'to' => '2026-12-31'], $dashboard['period']);
        self::assertSame('EUR', $dashboard['currency']);
        // 100 + 1000 − 200 − 50 − 30 − 40 (o estorno e a transferência anulam-se)
        self::assertSame('780.00', $dashboard['totalBalance']);
        self::assertSame(['1000.00', '280.00', '720.00'], [$dashboard['income'], $dashboard['expense'], $dashboard['net']]);
        self::assertSame([['Casa', '250.00'], ['Lazer', '30.00']], array_map(
            static fn (mixed $c): array => \is_array($c) ? [$c['name'], $c['total']] : [],
            (array) $dashboard['topCategories'],
        ));
        $top = (array) $dashboard['topCategories'];
        self::assertIsArray($top[1]);
        self::assertSame($ids['lazer'], $top[1]['categoryId']);

        self::assertSame([['Renda', 100], ['Casa', 83]], array_map(
            static fn (mixed $b): array => \is_array($b) ? [$b['categoryName'], $b['percent']] : [],
            (array) $dashboard['budgetsAtRisk'],
        ));

        self::assertSame([[
            'id' => $ids['goal'],
            'name' => 'Férias',
            'targetAmount' => '1000.00',
            'currency' => 'EUR',
            'targetDate' => null,
            'status' => 'ACTIVE',
            'contributed' => '400.00',
            'remaining' => '600.00',
            'progressPercent' => 40,
        ]], $dashboard['goals']);
    }

    public function testRecentTransactionsAreTheLatestOfAnyTypeWithNames(): void
    {
        $ids = $this->scenario();

        $recent = (array) $this->dashboard()['recentTransactions'];

        // 8 linhas: rendimento, 4 despesas, o estorno, a transferência (uma linha) e a de novembro
        self::assertCount(8, $recent);
        self::assertIsArray($recent[0]);
        self::assertIsString($recent[0]['id']);
        // o estorno tem a data de hoje no fuso do utilizador (o relógio do mockTime())
        self::assertSame('2026-12-15', $recent[0]['date']);
        self::assertSame([
            'id' => $recent[0]['id'],
            'date' => $recent[0]['date'],
            'description' => 'Estorno: Concerto',
            'type' => 'INCOME',
            'amount' => '80.00',
            'currency' => 'EUR',
            'status' => 'CONFIRMED',
            'accountId' => $ids['main'],
            'accountName' => 'Conta à ordem',
            'categoryId' => $ids['lazer'],
            'categoryName' => 'Lazer',
        ], $recent[0]);
        self::assertSame([$recent[0]['date'], '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01', '2026-11-20'], array_column($recent, 'date'));
        // a transferência é uma linha só, sem categoria, com as duas contas pela ordem do dinheiro
        self::assertIsArray($recent[1]);
        self::assertSame(['TRANSFER_OUT', 'Conta à ordem → Poupança', null], [$recent[1]['type'], $recent[1]['accountName'], $recent[1]['categoryName']]);
        // a original estornada continua na lista, com o estado REVERSED
        self::assertIsArray($recent[2]);
        self::assertSame(['Concerto', 'EXPENSE', 'REVERSED'], [$recent[2]['description'], $recent[2]['type'], $recent[2]['status']]);
    }

    public function testExplicitPeriod(): void
    {
        $this->scenario();

        $dashboard = $this->dashboard('?from=2026-11-01&to=2026-11-30');

        self::assertSame(['from' => '2026-11-01', 'to' => '2026-11-30'], $dashboard['period']);
        self::assertSame(['0.00', '40.00', '-40.00'], [$dashboard['income'], $dashboard['expense'], $dashboard['net']]);
        self::assertSame([['Casa', '40.00']], array_map(static fn (mixed $c): array => \is_array($c) ? [$c['name'], $c['total']] : [], (array) $dashboard['topCategories']));
        // o saldo é sempre o atual e os orçamentos em risco são sempre os do mês atual
        self::assertSame('780.00', $dashboard['totalBalance']);
        self::assertSame(['Renda', 'Casa'], array_column((array) $dashboard['budgetsAtRisk'], 'categoryName'));
    }

    public function testDefaultPeriodIsTheCurrentMonthInTheUserTimezone(): void
    {
        $this->requestAs($this->client, $this->alice, 'PATCH', '/api/v1/me', ['timezone' => 'Pacific/Auckland']);
        self::assertResponseIsSuccessful();

        // em UTC ainda é dezembro; em Auckland já é janeiro
        self::mockTime('2026-12-31 23:30:00 UTC');

        self::assertSame(['from' => '2027-01-01', 'to' => '2027-01-31'], $this->dashboard()['period']);
    }

    public function testOtherUserSeesAnEmptyDashboard(): void
    {
        $this->scenario();

        self::assertSame([
            'period' => ['from' => '2026-12-01', 'to' => '2026-12-31'],
            'currency' => 'EUR',
            'totalBalance' => '0.00',
            'income' => '0.00',
            'expense' => '0.00',
            'net' => '0.00',
            'topCategories' => [],
            'budgetsAtRisk' => [],
            'recentTransactions' => [],
            'goals' => [],
        ], $this->dashboard(as: $this->createUser()));
    }

    public function testInvalidPeriodIsRejected(): void
    {
        foreach (['?from=2026-12-31&to=2026-12-01' => 'to', '?from=2026-12-01' => 'to', '?from=2026-12-01&to=31-12-2026' => 'to'] as $query => $field) {
            $this->requestAs($this->client, $this->alice, 'GET', self::URI.$query);
            self::assertResponseStatusCodeSame(422, $query);
            self::assertIsArray(self::json($this->client)['errors']);
            self::assertArrayHasKey($field, self::json($this->client)['errors'], $query);
        }
    }

    public function testQueryCountDoesNotGrowWithData(): void
    {
        $c = $this->client;
        $account = $this->createAccount($c, $this->alice, ['openingBalance' => '100.00']);
        $casa = $this->createCategory($c, $this->alice, 'Casa');
        $this->createExpense($c, $this->alice, $account, $casa, ['amount' => '90.00', 'date' => '2026-12-02']);
        $this->createBudget($this->alice, $casa, '100.00');
        $this->contribute($this->alice, $this->createGoal($this->alice, 'Férias', '500.00'), $account, '10.00');

        $this->dashboard();   // aquecimento: o 1.º pedido pode fazer trabalho que não se repete
        $few = $this->countDashboardQueries();

        // mais contas, categorias (com subcategorias), transações, transferências, orçamentos e objetivos
        $accounts = [$account, $this->createAccount($c, $this->alice, ['name' => 'B']), $this->createAccount($c, $this->alice, ['name' => 'C'])];
        $categories = [$casa];
        foreach (['Lazer', 'Saúde', 'Transportes'] as $name) {
            $parent = $this->createCategory($c, $this->alice, $name);
            $categories[] = $parent;
            $categories[] = $this->createCategory($c, $this->alice, "$name (sub)", parentId: $parent);
            $this->createBudget($this->alice, $parent, '50.00');
        }
        foreach (range(1, 12) as $i) {
            $this->createExpense($c, $this->alice, $accounts[$i % 3], $categories[$i % \count($categories)], ['amount' => '20.00', 'date' => \sprintf('2026-12-%02d', $i)]);
        }
        $this->createTransfer($c, $this->alice, $accounts[0], $accounts[1], ['amount' => '5.00', 'date' => '2026-12-03']);
        foreach (range(1, 4) as $i) {
            $goal = $this->createGoal($this->alice, "Objetivo $i", '100.00');
            $this->contribute($this->alice, $goal, $accounts[$i % 3], '20.00');
            $this->contribute($this->alice, $goal, $accounts[($i + 1) % 3], '30.00');
        }

        $many = $this->countDashboardQueries();
        $dashboard = self::json($c);
        self::assertCount(5, (array) $dashboard['goals']);
        self::assertCount(4, (array) $dashboard['budgetsAtRisk']);
        self::assertCount(10, (array) $dashboard['recentTransactions']);

        self::assertSame($few, $many, 'O número de queries do dashboard não pode crescer com os dados (N+1).');
        // 7 do dashboard + o carregamento do utilizador (8 na altura em que o teste foi escrito)
        self::assertLessThanOrEqual(10, $few);
    }

    private function countDashboardQueries(): int
    {
        $this->client->enableProfiler();
        $this->requestAs($this->client, $this->alice, 'GET', self::URI);
        self::assertResponseIsSuccessful();

        $profile = $this->client->getProfile();
        self::assertInstanceOf(Profile::class, $profile);
        $collector = $profile->getCollector('db');
        self::assertInstanceOf(DoctrineDataCollector::class, $collector);

        return $collector->getQueryCount();
    }

    /** Como em /reports/categories: as importadas sem categoria também são despesa. */
    public function testTopCategoriesIncludeUncategorizedSpending(): void
    {
        $c = $this->client;
        $account = $this->createAccount($c, $this->alice);
        $casa = $this->createCategory($c, $this->alice, 'Casa');
        $this->createExpense($c, $this->alice, $account, $casa, ['amount' => '10.00', 'date' => '2026-12-02']);
        $imported = $this->createExpense($c, $this->alice, $account, $casa, ['amount' => '70.00', 'date' => '2026-12-03']);
        self::getContainer()->get(\Doctrine\DBAL\Connection::class)->executeStatement('UPDATE transaction SET category_id = NULL WHERE id = ?', [$imported]);

        self::assertSame([
            ['categoryId' => null, 'name' => null, 'total' => '70.00'],
            ['categoryId' => $casa, 'name' => 'Casa', 'total' => '10.00'],
        ], $this->dashboard()['topCategories']);
    }
}
