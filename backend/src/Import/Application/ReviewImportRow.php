<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportNotEditable;
use App\Import\Domain\ImportRow;
use App\Import\Infrastructure\ImportRowRepository;
use App\Ledger\Domain\Category;
use App\Shared\UI\Http\CodedConflict;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Step 3 of the import: the user forces, skips or categorizes rows. The batch is locked, so that
 * no row changes while a confirmation or a new mapping runs.
 */
final readonly class ReviewImportRow
{
    public function __construct(private EntityManagerInterface $em, private ImportRowRepository $rows, private ClockInterface $clock)
    {
    }

    /** @param 'force'|'skip'|'unforce' $action */
    public function act(ImportBatch $batch, ImportRow $row, string $action): ImportRow
    {
        return $this->locked($batch, $row, function () use ($batch, $row, $action): void {
            match ($action) {
                'force' => $row->force(),
                'skip' => $row->skip(),
                'unforce' => $row->unforce(),
            };
            $this->em->flush();
            $batch->recount($this->rows->countByStatus($batch));
        });
    }

    public function chooseCategory(ImportBatch $batch, ImportRow $row, ?Category $category): ImportRow
    {
        return $this->locked($batch, $row, static function () use ($row, $category): void {
            $row->chooseCategory($category);
        });
    }

    /** @param callable(): void $change */
    private function locked(ImportBatch $batch, ImportRow $row, callable $change): ImportRow
    {
        try {
            $this->em->wrapInTransaction(function () use ($batch, $row, $change): void {
                $this->em->refresh($batch, LockMode::PESSIMISTIC_WRITE);
                // A new mapping, committed while this request waited for the lock, deletes the rows.
                // refresh() leaves a deleted entity as it was, so the row is looked up first.
                if (false === $this->em->getConnection()->fetchOne('SELECT 1 FROM import_row WHERE id = ?', [$row->getId()->toRfc4122()])) {
                    throw new NotFoundHttpException('Row not found.');
                }
                $this->em->refresh($row);
                $batch->assertNotExpired($this->clock->now());
                $batch->assertReviewable();
                $change();
            });
        } catch (ImportNotEditable $e) {
            throw new CodedConflict($e->problemCode, $e->getMessage(), $e);
        }

        return $row;
    }
}
