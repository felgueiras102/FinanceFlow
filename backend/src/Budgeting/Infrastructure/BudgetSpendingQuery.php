<?php

declare(strict_types=1);

namespace App\Budgeting\Infrastructure;

use App\Identity\Domain\User;
use Brick\Math\BigDecimal;
use Doctrine\DBAL\Connection;

/**
 * Gasto por categoria num intervalo de datas, numa só query para todos os orçamentos do mês.
 *
 * Conta só despesas confirmadas que não são estornos: a original estornada fica REVERSED e a
 * compensatória tem reversal_of_id. As pernas de transferência não têm categoria e nunca entram.
 */
final readonly class BudgetSpendingQuery
{
    public function __construct(private Connection $conn)
    {
    }

    /**
     * Cada linha soma para a própria categoria e para a mãe (a hierarquia tem no máximo 2 níveis).
     * Agrupar por categoria evita as linhas multiplicadas de um LEFT JOIN às subcategorias.
     *
     * @return array<string, array<string, string>> categoryId => moeda => gasto (a mãe inclui as filhas)
     */
    public function spentByCategory(User $user, \DateTimeImmutable $from, \DateTimeImmutable $to): array
    {
        /** @var list<array{category_id: string, parent_id: ?string, currency: string, spent: string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            <<<'SQL'
                SELECT c.id AS category_id, c.parent_id, t.currency, SUM(t.amount) AS spent
                  FROM transaction t
                  JOIN category c ON c.id = t.category_id
                 WHERE t.user_id = :user
                   AND t.type = 'EXPENSE'
                   AND t.status = 'CONFIRMED'
                   AND t.reversal_of_id IS NULL
                   AND t.transaction_date BETWEEN :from AND :to
                 GROUP BY c.id, c.parent_id, t.currency
                SQL,
            ['user' => $user->getId()->toRfc4122(), 'from' => $from->format('Y-m-d'), 'to' => $to->format('Y-m-d')],
        );

        $totals = [];
        foreach ($rows as $row) {
            foreach (array_filter([$row['category_id'], $row['parent_id']]) as $categoryId) {
                $totals[$categoryId][$row['currency']] = BigDecimal::of($totals[$categoryId][$row['currency']] ?? '0')->plus($row['spent']);
            }
        }

        return array_map(
            static fn (array $byCurrency): array => array_map(static fn (BigDecimal $d): string => (string) $d, $byCurrency),
            $totals,
        );
    }
}
