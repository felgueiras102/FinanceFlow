<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use App\Import\Domain\MerchantKey;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Symfony\Component\Uid\Uuid;

/**
 * Suggests, for each VALID or DUPLICATE row, the category that the user chose last time for the
 * same merchant (MerchantKey) and the same direction (income or expense).
 *
 * Only the user's own transactions are read: this query is plain SQL and does not go through
 * findOwned(), so the "t.user_id = :u" filter is what keeps users apart (CategorySuggestionTest).
 */
final readonly class CategorySuggester
{
    private const int HISTORY = 5000;

    public function __construct(private Connection $conn)
    {
    }

    public function suggest(Uuid $batchId, Uuid $userId): void
    {
        $known = $this->history($userId);
        if ([] === $known) {
            return;
        }
        /** @var list<array{id: string, description: string, amount: string}> $rows */
        $rows = $this->conn->fetchAllAssociative(
            "SELECT id, description, amount FROM import_row WHERE batch_id = ? AND status IN ('VALID', 'DUPLICATE')",
            [$batchId->toRfc4122()],
        );

        $byCategory = [];
        foreach ($rows as $row) {
            $type = str_starts_with($row['amount'], '-') ? 'EXPENSE' : 'INCOME';
            $category = $known[$type.'|'.MerchantKey::of($row['description'])] ?? null;
            if (null !== $category) {
                $byCategory[$category][] = $row['id'];
            }
        }
        foreach ($byCategory as $category => $ids) {
            foreach (array_chunk($ids, 1000) as $chunk) {
                $this->conn->executeStatement(
                    'UPDATE import_row SET category_id = :c, category_suggested = true WHERE id IN (:ids)',
                    ['c' => $category, 'ids' => $chunk],
                    ['ids' => ArrayParameterType::STRING],
                );
            }
        }
    }

    /** @return array<string, string> "EXPENSE|pingo doce" => id of the most recent category */
    private function history(Uuid $userId): array
    {
        /** @var list<array{type: string, description: string, category_id: string}> $rows */
        $rows = $this->conn->fetchAllAssociative(<<<'SQL'
            SELECT t.type, t.description, t.category_id
              FROM transaction t
              JOIN category c ON c.id = t.category_id AND c.user_id = t.user_id
             WHERE t.user_id = :u AND c.archived = false
               AND t.status = 'CONFIRMED' AND t.reversal_of_id IS NULL AND t.type IN ('INCOME', 'EXPENSE')
             ORDER BY t.transaction_date DESC, t.created_at DESC, t.id DESC
             LIMIT :n
            SQL, ['u' => $userId->toRfc4122(), 'n' => self::HISTORY], ['n' => ParameterType::INTEGER]);

        $known = [];
        foreach ($rows as $row) {
            $key = MerchantKey::of($row['description']);
            if ('' !== $key) {
                // newest first: the first match is the latest choice
                $known[$row['type'].'|'.$key] ??= $row['category_id'];
            }
        }

        return $known;
    }
}
