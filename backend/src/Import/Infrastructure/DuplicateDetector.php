<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use App\Import\Domain\Fingerprint;
use App\Import\Domain\RowError;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Symfony\Component\Uid\Uuid;

/**
 * Marks as DUPLICATE the VALID rows of a batch that already exist in the account, or in an
 * earlier row of the same file.
 *
 * "Already exists" means a transaction with the same date, signed amount and normalized
 * description (the Fingerprint formula):
 * - imported transactions keep their fingerprint, and PostgreSQL compares it in one UPDATE.
 *   Reversed ones and their reversals still count: the bank movement was imported once;
 * - transactions recorded by hand have no fingerprint, so it is computed here, only for the
 *   dates of the file. Reversed ones and reversals do not count: they say the movement did not
 *   happen as recorded.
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
     * Also runs on confirmation, because another batch of the same file, or a transaction recorded
     * by hand, may have appeared since the mapping. Rows that the user forced are left alone.
     *
     * @return int the number of rows marked
     */
    public function markAlreadyImported(Uuid $batchId, Uuid $accountId): int
    {
        $params = ['b' => $batchId->toRfc4122(), 'a' => $accountId->toRfc4122(),
            'code' => RowError::ALREADY_IMPORTED->value, 'message' => RowError::ALREADY_IMPORTED->message()];

        $marked = (int) $this->conn->executeStatement(<<<'SQL'
            UPDATE import_row r
               SET status = 'DUPLICATE', error_code = :code, error_message = :message
             WHERE r.batch_id = :b AND r.status = 'VALID' AND r.forced = false
               AND EXISTS (SELECT 1 FROM transaction t
                            WHERE t.account_id = :a AND t.import_fingerprint = r.fingerprint)
            SQL, $params);

        // in chunks, so that a long period never reaches the limit of bound parameters
        foreach (array_chunk($this->recordedFingerprints($batchId, $accountId), 1000) as $chunk) {
            $marked += (int) $this->conn->executeStatement(<<<'SQL'
                UPDATE import_row r
                   SET status = 'DUPLICATE', error_code = :code, error_message = :message
                 WHERE r.batch_id = :b AND r.status = 'VALID' AND r.forced = false
                   AND r.fingerprint IN (:fingerprints)
                SQL, [...$params, 'fingerprints' => $chunk], ['fingerprints' => ArrayParameterType::STRING]);
        }

        return $marked;
    }

    /**
     * The fingerprints of the transactions recorded by hand in the account, between the first and
     * the last date of the rows still VALID.
     *
     * @return list<string>
     */
    private function recordedFingerprints(Uuid $batchId, Uuid $accountId): array
    {
        $range = $this->conn->fetchAssociative(<<<'SQL'
            SELECT MIN(transaction_date) AS first, MAX(transaction_date) AS last
              FROM import_row
             WHERE batch_id = :b AND status = 'VALID' AND forced = false
            SQL, ['b' => $batchId->toRfc4122()]);
        if (false === $range || null === $range['first']) {
            return [];
        }

        /** @var list<array{transaction_date: string, amount: numeric-string, type: string, description: string}> $transactions */
        $transactions = $this->conn->fetchAllAssociative(<<<'SQL'
            SELECT transaction_date, amount, type, description
              FROM transaction
             WHERE account_id = :a AND import_fingerprint IS NULL
               AND status = 'CONFIRMED' AND reversal_of_id IS NULL
               AND transaction_date BETWEEN :first AND :last
            SQL, ['a' => $accountId->toRfc4122(), 'first' => $range['first'], 'last' => $range['last']]);

        $fingerprints = [];
        foreach ($transactions as $t) {
            // the amount is always positive in the ledger: the direction comes from the type
            $amount = BigDecimal::of($t['amount'])->toScale(2, RoundingMode::HalfUp);
            if (\in_array($t['type'], ['EXPENSE', 'TRANSFER_OUT'], true)) {
                $amount = $amount->negated();
            }
            $fingerprints[Fingerprint::of($accountId, new \DateTimeImmutable($t['transaction_date']), (string) $amount, $t['description'])] = true;
        }

        return array_keys($fingerprints);
    }
}
