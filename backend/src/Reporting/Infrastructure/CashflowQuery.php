<?php

declare(strict_types=1);

namespace App\Reporting\Infrastructure;

use App\Identity\Domain\User;
use App\Reporting\Domain\PeriodTotals;
use App\Reporting\Domain\ReportPeriod;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;

/**
 * Receitas e despesas por mês ou por semana, sem buracos: os baldes vêm do generate_series e as
 * transações entram por LEFT JOIN, por isso um mês sem movimentos aparece com zeros.
 * As mesmas regras do PeriodTotalsQuery.
 */
final readonly class CashflowQuery
{
    /** Allowlist: os valores do pedido nunca chegam ao SQL. As semanas começam à segunda-feira (ISO 8601). */
    public const array GRANULARITY = [
        'month' => ['unit' => 'month', 'step' => '1 month'],
        'week' => ['unit' => 'week', 'step' => '1 week'],
    ];

    public function __construct(private Connection $conn)
    {
    }

    /**
     * O 1.º e o último balde podem começar antes de from ou acabar depois de to; o BETWEEN garante
     * que só contam as datas do período.
     *
     * @param key-of<self::GRANULARITY> $granularity
     *
     * @return list<array{start: \DateTimeImmutable, totals: PeriodTotals}> por ordem cronológica
     */
    public function series(User $user, ReportPeriod $period, string $granularity): array
    {
        $currency = $user->getBaseCurrency();
        // CAST(... AS timestamp), e não timestamptz: o date_trunc não depende do TimeZone da sessão.
        // Os filtros de t ficam no ON: no WHERE transformavam o LEFT JOIN num INNER JOIN.
        /** @var list<array{start: string, income: numeric-string, expense: numeric-string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            <<<'SQL'
                WITH buckets AS (
                  SELECT d::date AS start, (d + CAST(:step AS interval))::date AS next
                    FROM generate_series(date_trunc(:unit, CAST(:from AS timestamp)),
                                         date_trunc(:unit, CAST(:to AS timestamp)),
                                         CAST(:step AS interval)) AS d
                )
                SELECT b.start,
                       COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'INCOME'), 0)  AS income,
                       COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'EXPENSE'), 0) AS expense
                  FROM buckets b
                  LEFT JOIN transaction t
                         ON t.user_id = :user
                        AND t.currency = :currency
                        AND t.type IN ('INCOME', 'EXPENSE')
                        AND t.status = 'CONFIRMED'
                        AND t.reversal_of_id IS NULL
                        AND t.transaction_date BETWEEN CAST(:from AS date) AND CAST(:to AS date)
                        AND t.transaction_date >= b.start
                        AND t.transaction_date < b.next
                 GROUP BY b.start
                 ORDER BY b.start
                SQL,
            [
                ...self::GRANULARITY[$granularity],
                'user' => $user->getId()->toRfc4122(), 'currency' => $currency,
                'from' => $period->from->format('Y-m-d'), 'to' => $period->to->format('Y-m-d'),
            ],
        );

        return array_map(static fn (array $row): array => [
            'start' => \DateTimeImmutable::createFromFormat('!Y-m-d', $row['start']) ?: throw new \UnexpectedValueException('Invalid bucket date.'),
            'totals' => new PeriodTotals(Money::of($row['income'], $currency), Money::of($row['expense'], $currency)),
        ], $rows);
    }
}
