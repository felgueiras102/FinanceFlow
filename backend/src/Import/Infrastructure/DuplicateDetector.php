<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use App\Import\Domain\RowError;
use Doctrine\DBAL\Connection;
use Symfony\Component\Uid\Uuid;

/**
 * Marks as DUPLICATE the VALID rows of a batch whose fingerprint already exists in a transaction
 * of the account, or in an earlier row of the same file. PostgreSQL does both checks with one
 * UPDATE each, instead of loading thousands of fingerprints into PHP.
 *
 * Reversed transactions and their reversals still count: the bank movement was imported once.
 */
final readonly class DuplicateDetector
{
    public function __construct(private Connection $conn)
    {
    }

    public function mark(Uuid $batchId, Uuid $accountId): void
    {
        $this->markAlreadyImported($batchId, $accountId);

        // the first occurrence stays VALID, the next ones become DUPLICATE
        $this->conn->executeStatement(<<<'SQL'
            UPDATE import_row r
               SET status = 'DUPLICATE', error_code = :code, error_message = :message
              FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY fingerprint ORDER BY row_number) AS n
                      FROM import_row
                     WHERE batch_id = :b AND status = 'VALID') d
             WHERE r.id = d.id AND d.n > 1
            SQL, ['b' => $batchId->toRfc4122(), 'code' => RowError::REPEATED_IN_FILE->value, 'message' => RowError::REPEATED_IN_FILE->message()]);
    }

    /**
     * Also runs on confirmation, because another batch of the same file may have been confirmed
     * since the mapping. Rows that the user forced are left alone.
     *
     * @return int the number of rows marked
     */
    public function markAlreadyImported(Uuid $batchId, Uuid $accountId): int
    {
        return (int) $this->conn->executeStatement(<<<'SQL'
            UPDATE import_row r
               SET status = 'DUPLICATE', error_code = :code, error_message = :message
             WHERE r.batch_id = :b AND r.status = 'VALID' AND r.forced = false
               AND EXISTS (SELECT 1 FROM transaction t
                            WHERE t.account_id = :a AND t.import_fingerprint = r.fingerprint)
            SQL, ['b' => $batchId->toRfc4122(), 'a' => $accountId->toRfc4122(),
            'code' => RowError::ALREADY_IMPORTED->value, 'message' => RowError::ALREADY_IMPORTED->message()]);
    }
}
