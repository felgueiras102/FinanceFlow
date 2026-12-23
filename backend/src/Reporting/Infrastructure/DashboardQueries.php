<?php

declare(strict_types=1);

namespace App\Reporting\Infrastructure;

use App\Identity\Domain\User;
use App\Reporting\Domain\ReportPeriod;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;

/** As queries do dashboard que não existem noutros módulos. Uma query cada, sem N+1. */
final readonly class DashboardQueries
{
    public function __construct(private Connection $conn)
    {
    }

    /**
     * As categorias de despesa com mais gasto no período, agregadas pela categoria-mãe
     * (a hierarquia tem no máximo 2 níveis). As mesmas regras do PeriodTotalsQuery.
     * As transações sem categoria (ex.: importadas) vêm numa linha com o id e o nome a null.
     *
     * @return list<array{category_id: ?string, name: ?string, total: numeric-string}>
     */
    public function topExpenseCategories(User $user, ReportPeriod $period, int $limit): array
    {
        /** @var list<array{category_id: ?string, name: ?string, total: numeric-string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            <<<'SQL'
                SELECT root.id AS category_id, root.name, SUM(t.amount) AS total
                  FROM transaction t
                  LEFT JOIN category c    ON c.id = t.category_id
                  LEFT JOIN category root ON root.id = COALESCE(c.parent_id, c.id)
                 WHERE t.user_id = :user
                   AND t.currency = :currency
                   AND t.type = 'EXPENSE'
                   AND t.status = 'CONFIRMED'
                   AND t.reversal_of_id IS NULL
                   AND t.transaction_date BETWEEN :from AND :to
                 GROUP BY root.id, root.name
                 ORDER BY total DESC, root.name ASC
                 LIMIT :limit
                SQL,
            [
                'user' => $user->getId()->toRfc4122(), 'currency' => $user->getBaseCurrency(),
                'from' => $period->from->format('Y-m-d'), 'to' => $period->to->format('Y-m-d'), 'limit' => $limit,
            ],
            ['limit' => ParameterType::INTEGER],
        );

        return $rows;
    }

    /**
     * As últimas transações, de qualquer tipo e estado (como na lista de transações), com os nomes
     * da conta e da categoria. As pernas de transferência não têm categoria. Uma transferência é
     * uma linha só, como no Figma: fica a perna de saída, e a conta é "Conta à ordem → Poupança".
     *
     * @return list<array{id: string, date: string, description: string, type: string, amount: numeric-string, currency: string,
     *                    status: string, account_id: string, account_name: string, category_id: ?string, category_name: ?string}>
     */
    public function recentTransactions(User $user, int $limit): array
    {
        /** @var list<array{id: string, date: string, description: string, type: string, amount: numeric-string, currency: string, status: string, account_id: string, account_name: string, category_id: ?string, category_name: ?string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            <<<'SQL'
                SELECT t.id, t.transaction_date AS date, t.description, t.type, t.amount, t.currency, t.status,
                       a.id AS account_id,
                       CASE WHEN o.id IS NULL THEN a.name ELSE a.name || ' → ' || o.name END AS account_name,
                       c.id AS category_id, c.name AS category_name
                  FROM transaction t
                  JOIN account a       ON a.id = t.account_id
                  LEFT JOIN category c ON c.id = t.category_id
                  LEFT JOIN transfer tr ON tr.id = t.transfer_id
                  -- a outra conta da transferência
                  LEFT JOIN account o  ON o.id = CASE WHEN tr.from_account_id = t.account_id THEN tr.to_account_id ELSE tr.from_account_id END
                 WHERE t.user_id = :user
                   AND (t.transfer_id IS NULL OR t.type <> 'TRANSFER_IN')
                 ORDER BY t.transaction_date DESC, t.id DESC
                 LIMIT :limit
                SQL,
            ['user' => $user->getId()->toRfc4122(), 'limit' => $limit],
            ['limit' => ParameterType::INTEGER],
        );

        return $rows;
    }
}
