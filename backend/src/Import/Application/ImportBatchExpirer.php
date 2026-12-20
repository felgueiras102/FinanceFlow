<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Audit\Domain\AuditEvent;
use App\Import\Domain\ImportBatch;
use App\Import\Infrastructure\ImportFiles;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Batches that are not confirmed 24 hours after the upload become EXPIRED. Their rows and their
 * file are deleted: nobody confirmed them, so the data is not kept.
 *
 * The same run deletes the files older than 24 hours that no open batch needs: files left by a
 * failed upload, or by a deletion that failed after a confirmation.
 */
final readonly class ImportBatchExpirer
{
    public function __construct(private EntityManagerInterface $em, private ClockInterface $clock, private ImportFiles $files)
    {
    }

    /** @return int the number of expired batches */
    public function run(): int
    {
        $limit = $this->clock->now()->setTimezone(new \DateTimeZone('UTC'))->modify('-'.ImportBatch::MAX_AGE);

        /** @var list<array{id: string, user_id: string}> $expired */
        $expired = $this->em->wrapInTransaction(function () use ($limit): array {
            $conn = $this->em->getConnection();
            // One UPDATE with the status in the WHERE: a confirmation that holds the row lock makes this
            // statement wait, and then the CONFIRMED batch no longer matches.
            /** @var list<array{id: string, user_id: string}> $rows */
            $rows = $conn->fetchAllAssociative(<<<'SQL'
                UPDATE import_batch
                   SET status = 'EXPIRED', valid_rows = 0, invalid_rows = 0, duplicate_rows = 0, skipped_rows = 0
                 WHERE status IN ('UPLOADED', 'VALIDATED') AND created_at < ?
                RETURNING id, user_id
                SQL, [$limit->format('Y-m-d H:i:s')]);
            if ([] !== $rows) {
                $conn->executeStatement('DELETE FROM import_row WHERE batch_id IN (?)', [array_column($rows, 'id')], [ArrayParameterType::STRING]);
            }
            foreach ($rows as $row) {
                $this->em->persist(new AuditEvent(Uuid::fromString($row['user_id']), 'import.expired', 'import_batch', Uuid::fromString($row['id']), []));
            }

            return $rows;
        });

        // after the commit, so that a rollback never leaves a batch without its file
        $this->files->remove(...array_map(static fn (array $row): Uuid => Uuid::fromString($row['id']), $expired));
        $this->sweep($limit);

        return \count($expired);
    }

    private function sweep(\DateTimeImmutable $limit): void
    {
        $old = array_keys(array_filter($this->files->list(), static fn (int $mtime): bool => $mtime < $limit->getTimestamp()));
        if ([] === $old) {
            return;
        }
        /** @var list<string> $open */
        $open = $this->em->getConnection()->fetchFirstColumn(
            "SELECT id FROM import_batch WHERE id IN (?) AND status IN ('UPLOADED', 'VALIDATED')",
            [$old], [ArrayParameterType::STRING],
        );
        $this->files->remove(...array_map(Uuid::fromString(...), array_values(array_diff($old, $open))));
    }
}
