<?php

declare(strict_types=1);

namespace App\Reporting\Infrastructure;

use App\Identity\Domain\User;
use App\Reporting\Domain\PeriodTotals;
use App\Reporting\Domain\ReportPeriod;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;

/**
 * Receitas e despesas de um período, numa query. Usada pelo dashboard e pelo /reports/summary.
 *
 * Regras de todos os relatórios: só INCOME e EXPENSE (as pernas de transferência ficam de fora),
 * só CONFIRMED e sem reversal_of_id (assim saem a transação estornada, que fica REVERSED, e a
 * compensatória). Só a moeda base do utilizador: em v1, todas as contas a usam.
 */
final readonly class PeriodTotalsQuery
{
    public function __construct(private Connection $conn)
    {
    }

    public function totals(User $user, ReportPeriod $period): PeriodTotals
    {
        $currency = $user->getBaseCurrency();
        /** @var array{income: numeric-string, expense: numeric-string} $row */
        $row = $this->conn->fetchAssociative(
            <<<'SQL'
                SELECT COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'INCOME'), 0)  AS income,
                       COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'EXPENSE'), 0) AS expense
                  FROM transaction t
                 WHERE t.user_id = :user
                   AND t.currency = :currency
                   AND t.type IN ('INCOME', 'EXPENSE')
                   AND t.status = 'CONFIRMED'
                   AND t.reversal_of_id IS NULL
                   AND t.transaction_date BETWEEN :from AND :to
                SQL,
            [
                'user' => $user->getId()->toRfc4122(), 'currency' => $currency,
                'from' => $period->from->format('Y-m-d'), 'to' => $period->to->format('Y-m-d'),
            ],
        );

        // "1234.5600" → 1234.56 na escala da moeda
        return new PeriodTotals(Money::of($row['income'], $currency), Money::of($row['expense'], $currency));
    }
}
