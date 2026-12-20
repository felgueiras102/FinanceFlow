<?php

declare(strict_types=1);

namespace App\Tests\Shared;

use App\Identity\Domain\User;
use App\Ledger\Application\Recurrence\RecurringTransactionGenerator;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Doctrine\DBAL\Connection;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;

/**
 * As datas contabilísticas (DATE) são iguais para toda a gente; "hoje" e "este mês" dependem do fuso
 * de cada utilizador. Perto da meia-noite UTC do último dia do mês, Auckland (UTC+13 no verão) já
 * está no mês seguinte e Los Angeles (UTC−8) ainda não.
 */
final class TimezoneBoundaryTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    private const string AUCKLAND = 'Pacific/Auckland';
    private const string LOS_ANGELES = 'America/Los_Angeles';

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = static::createClient();
    }

    /** @return iterable<string, array{string, string, string, string}> instante UTC, fuso, hoje e mês esperados */
    public static function boundaries(): iterable
    {
        yield 'Auckland já está em janeiro' => ['2026-12-31 23:30:00 UTC', self::AUCKLAND, '2027-01-01', '2027-01'];
        yield 'Los Angeles ainda está em dezembro' => ['2026-12-31 23:30:00 UTC', self::LOS_ANGELES, '2026-12-31', '2026-12'];
        yield 'Los Angeles continua em dezembro depois da meia-noite UTC' => ['2027-01-01 00:30:00 UTC', self::LOS_ANGELES, '2026-12-31', '2026-12'];
        yield 'Los Angeles chega a janeiro às 08:00 UTC' => ['2027-01-01 08:30:00 UTC', self::LOS_ANGELES, '2027-01-01', '2027-01'];
        yield 'Auckland ainda está em dezembro às 10:30 UTC do dia 31' => ['2026-12-31 10:30:00 UTC', self::AUCKLAND, '2026-12-31', '2026-12'];
    }

    #[DataProvider('boundaries')]
    public function testTransactionsLandInTheRightMonthForEachTimezone(string $now, string $timezone, string $today, string $month): void
    {
        self::mockTime($now);
        $user = $this->userIn($timezone);
        $account = $this->createAccount($this->client, $user, ['openingDate' => '2026-12-01']);
        $casa = $this->createCategory($this->client, $user, 'Casa');
        // uma despesa no último minuto de dezembro e outra no primeiro de janeiro: só a data conta
        $december = $this->createExpense($this->client, $user, $account, $casa, ['amount' => '10.00', 'date' => '2026-12-31', 'description' => 'Último dia']);
        $this->createExpense($this->client, $user, $account, $casa, ['amount' => '20.00', 'date' => '2027-01-01', 'description' => 'Primeiro dia']);
        foreach (['2026-12' => '100.00', '2027-01' => '200.00'] as $budgetMonth => $limit) {
            $this->requestAs($this->client, $user, 'POST', '/api/v1/budgets', ['categoryId' => $casa, 'month' => $budgetMonth, 'limit' => $limit]);
            self::assertResponseStatusCodeSame(201);
        }

        $expense = '2026-12' === $month ? '10.00' : '20.00';
        $lastDay = '2026-12' === $month ? '2026-12-31' : '2027-01-31';
        $period = ['from' => $month.'-01', 'to' => $lastDay];

        // painel: sem from/to, o mês atual do utilizador
        $dashboard = $this->get($user, '/api/v1/dashboard');
        self::assertSame($period, $dashboard['period'], $timezone);
        self::assertSame($expense, $dashboard['expense'], $timezone);

        // orçamentos: sem ?month, o mês atual do utilizador, com o gasto desse mês
        $budgets = $this->get($user, '/api/v1/budgets');
        self::assertSame([$month], array_column($budgets, 'month'), $timezone);
        self::assertSame([$expense], array_column($budgets, 'spent'), $timezone);

        // relatórios: o resumo e as categorias usam o mesmo período por defeito
        $summary = $this->get($user, '/api/v1/reports/summary');
        self::assertSame($period, $summary['period'], $timezone);
        self::assertIsArray($summary['current']);
        self::assertSame($expense, $summary['current']['expense'], $timezone);
        $categories = $this->get($user, '/api/v1/reports/categories');
        self::assertSame($period, $categories['period'], $timezone);

        // a data volta exatamente como foi enviada, sem hora nem fuso
        self::assertSame('2026-12-31', $this->get($user, '/api/v1/transactions/'.$december)['date']);

        // o estorno tem a data de hoje no fuso do utilizador
        $this->requestAs($this->client, $user, 'POST', "/api/v1/transactions/$december/reversal");
        self::assertResponseStatusCodeSame(201);
        self::assertSame($today, self::json($this->client)['date'], $timezone);
    }

    public function testTransferReversalIsDatedTodayInTheUserTimezone(): void
    {
        self::mockTime('2026-12-31 23:30:00 UTC');
        foreach ([self::AUCKLAND => '2027-01-01', self::LOS_ANGELES => '2026-12-31'] as $timezone => $today) {
            $user = $this->userIn($timezone);
            $from = $this->createAccount($this->client, $user, ['name' => 'Origem', 'openingBalance' => '100.00', 'openingDate' => '2026-12-01']);
            $to = $this->createAccount($this->client, $user, ['name' => 'Destino', 'openingDate' => '2026-12-01']);
            $transfer = $this->createTransfer($this->client, $user, $from, $to, ['amount' => '10.00', 'date' => '2026-12-31']);

            $this->requestAs($this->client, $user, 'POST', "/api/v1/transfers/$transfer/reversal");

            self::assertResponseStatusCodeSame(201);
            self::assertSame($today, self::json($this->client)['date'], $timezone);
        }
    }

    public function testRecurrenceDueOnTheFirstIsOnlyGeneratedWhereItIsAlreadyTheFirst(): void
    {
        self::mockTime('2026-12-31 23:30:00 UTC');
        $rules = [];
        foreach ([self::AUCKLAND, self::LOS_ANGELES] as $timezone) {
            $user = $this->userIn($timezone);
            $account = $this->createAccount($this->client, $user, ['openingDate' => '2026-12-01']);
            $this->requestAs($this->client, $user, 'POST', '/api/v1/recurrence-rules', [
                'type' => 'EXPENSE', 'accountId' => $account, 'categoryId' => $this->createCategory($this->client, $user, 'Casa'),
                'amount' => '650.00', 'description' => 'Renda', 'frequency' => 'MONTHLY', 'startDate' => '2027-01-01', 'dayOfMonth' => 1,
            ]);
            self::assertResponseStatusCodeSame(201);
            $id = self::json($this->client)['id'];
            self::assertIsString($id);
            $rules[$timezone] = $id;
        }

        self::getContainer()->get(RecurringTransactionGenerator::class)->run();

        self::assertSame(['2027-01-01'], $this->occurrences($rules[self::AUCKLAND]));
        self::assertSame([], $this->occurrences($rules[self::LOS_ANGELES]));
    }

    private function userIn(string $timezone): User
    {
        $user = $this->createUser();
        $this->requestAs($this->client, $user, 'PATCH', '/api/v1/me', ['timezone' => $timezone]);
        self::assertResponseIsSuccessful();

        return $user;
    }

    /** @return array<mixed> */
    private function get(User $user, string $uri): array
    {
        $this->requestAs($this->client, $user, 'GET', $uri);
        self::assertResponseIsSuccessful();

        return self::json($this->client);
    }

    /** @return list<string> */
    private function occurrences(string $ruleId): array
    {
        /** @var list<string> $dates */
        $dates = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            'SELECT transaction_date::text FROM transaction WHERE recurrence_rule_id = ? ORDER BY 1',
            [$ruleId],
        );

        return $dates;
    }
}
