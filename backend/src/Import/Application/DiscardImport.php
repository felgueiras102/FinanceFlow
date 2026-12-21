<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Audit\Application\AuditLogger;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportNotEditable;
use App\Import\Infrastructure\ImportFiles;
use App\Shared\UI\Http\CodedConflict;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;

/**
 * The owner gives up an import before confirming it. Like the expiry, nothing of it is kept: the
 * batch is deleted, its rows with it (ON DELETE CASCADE), and then its file. Only the audit event
 * remains.
 *
 * The batch row is locked first, so a discard that waited for a confirmation sees CONFIRMED and is
 * refused (409 IMPORT_ALREADY_CONFIRMED).
 */
final readonly class DiscardImport
{
    public function __construct(private EntityManagerInterface $em, private ImportFiles $files, private AuditLogger $audit)
    {
    }

    public function __invoke(ImportBatch $batch): void
    {
        $id = $batch->getId();
        try {
            $this->em->wrapInTransaction(function () use ($batch): void {
                $this->em->refresh($batch, LockMode::PESSIMISTIC_WRITE);
                $batch->assertDiscardable();
                $this->audit->record($batch->getUser(), 'import.discarded', 'import_batch', $batch->getId(),
                    ['accountId' => $batch->getAccount()->getId()->toRfc4122(), 'filename' => $batch->getFilename(), 'status' => $batch->getStatus()->value]);
                $this->em->remove($batch);
            });
        } catch (ImportNotEditable $e) {
            throw new CodedConflict($e->problemCode, $e->getMessage(), $e);
        }
        // after the commit, so that a rollback never leaves a batch without its file
        $this->files->remove($id);
    }
}
