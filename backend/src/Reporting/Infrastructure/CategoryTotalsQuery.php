<?php

declare(strict_types=1);

namespace App\Reporting\Infrastructure;

use App\Identity\Domain\User;
use App\Reporting\Domain\ReportPeriod;
use Doctrine\DBAL\Connection;

/**
 * Totais de um tipo (INCOME ou EXPENSE) por categoria, numa query, com a categoria-mãe de cada uma
 * (a hierarquia tem no máximo 2 níveis). A árvore monta-se em PHP. As mesmas regras do PeriodTotalsQuery.
 */
final readonly class CategoryTotalsQuery
{
    public function __construct(private Connection $conn)
    {
    }

    /**
     * Uma linha por categoria com movimentos no período; uma mãe só aparece se tiver lançamentos diretos.
     * As transações sem categoria (ex.: importadas) vêm numa linha com `id` e `name` a null, para o
     * total bater certo com o do PeriodTotalsQuery.
     *
     * @param 'INCOME'|'EXPENSE' $type
     *
     * @return list<array{id: ?string, name: ?string, parent_id: ?string, parent_name: ?string, total: numeric-string}>
     */
    public function totals(User $user, ReportPeriod $period, string $type): array
    {
        /** @var list<array{id: ?string, name: ?string, parent_id: ?string, parent_name: ?string, total: numeric-string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            <<<'SQL'
                SELECT c.id, c.name, c.parent_id, p.name AS parent_name, SUM(t.amount) AS total
                  FROM transaction t
                  LEFT JOIN category c ON c.id = t.category_id
                  LEFT JOIN category p ON p.id = c.parent_id
                 WHERE t.user_id = :user
                   AND t.currency = :currency
                   AND t.type = :type
                   AND t.status = 'CONFIRMED'
                   AND t.reversal_of_id IS NULL
                   AND t.transaction_date BETWEEN :from AND :to
                 GROUP BY c.id, c.name, c.parent_id, p.name
                SQL,
            [
                'user' => $user->getId()->toRfc4122(), 'currency' => $user->getBaseCurrency(), 'type' => $type,
                'from' => $period->from->format('Y-m-d'), 'to' => $period->to->format('Y-m-d'),
            ],
        );

        return $rows;
    }
}
