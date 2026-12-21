<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Audit\Application\AuditLogger;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportNotEditable;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ImportStatus;
use App\Import\Infrastructure\DuplicateDetector;
use App\Import\Infrastructure\ImportFiles;
use App\Import\Infrastructure\ImportRowRepository;
use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionType;
use App\Shared\UI\Http\CodedConflict;
use App\Shared\UI\Http\CodedUnprocessable;
use Brick\Math\BigDecimal;
use Brick\Money\Money;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Step 4 of the import: creates one transaction per VALID row, all in one database transaction.
 *
 * Idempotent: the batch row is locked (SELECT ... FOR UPDATE) and its status is read after the
 * lock, so a second call waits for the first one and then returns the same result.
 *
 * Two batches of the same file can both be reviewed before either is confirmed. So the
 * confirmations of one account are serialized (advisory lock) and the "already imported" check
 * runs again under that lock: the second batch imports only what the first did not.
 */
final readonly class ConfirmImport
{
    private const int CHUNK = 500;

    public function __construct(
        private EntityManagerInterface $em,
        private ImportRowRepository $rows,
        private ImportFiles $files,
        private AuditLogger $audit,
        private ClockInterface $clock,
        private DuplicateDetector $duplicates,
    ) {
    }

    public function __invoke(ImportBatch $batch): ConfirmOutput
    {
        try {
            $output = $this->em->wrapInTransaction(function () use ($batch): ConfirmOutput {
                $this->em->refresh($batch, LockMode::PESSIMISTIC_WRITE);
                // a discard committed while this request waited deleted the batch; refresh() leaves it as it was
                if (false === $this->em->getConnection()->fetchOne('SELECT 1 FROM import_batch WHERE id = ?', [$batch->getId()->toRfc4122()])) {
                    throw new NotFoundHttpException('Import not found.');
                }
                if (ImportStatus::CONFIRMED === $batch->getStatus()) {
                    return ConfirmOutput::from($batch);
                }
                $batch->assertNotExpired($this->clock->now());
                if (ImportStatus::UPLOADED === $batch->getStatus()) {
                    throw new ImportNotEditable('Map the columns before confirming.', 'IMPORT_NOT_MAPPED');
                }
                $batch->assertReviewable();
                $account = $batch->getAccount();
                $this->em->refresh($account);
                if ($account->isArchived()) {
                    throw new CodedUnprocessable('ACCOUNT_ARCHIVED', 'Account is archived.');
                }
                // released at commit or rollback
                $this->em->getConnection()->executeStatement('SELECT pg_advisory_xact_lock(hashtextextended(?, 0))', ['import:'.$account->getId()->toRfc4122()]);
                if ($this->duplicates->markAlreadyImported($batch->getId(), $account->getId()) > 0) {
                    $batch->recount($this->rows->countByStatus($batch));
                }

                $imported = 0;
                // each chunk changes the rows to IMPORTED, so the next query returns the next rows
                while ([] !== $chunk = $this->rows->validOf($batch, self::CHUNK)) {
                    $done = [];
                    foreach ($chunk as $row) {
                        $transaction = $this->transactionFor($batch, $row);
                        $this->em->persist($transaction);
                        $row->markImported($transaction);
                        $done[] = $row;
                        $done[] = $transaction;
                    }
                    $this->em->flush();
                    // keeps memory flat with 10 000 rows; clear() would also detach the batch and the user
                    foreach ($done as $entity) {
                        $this->em->detach($entity);
                    }
                    $imported += \count($chunk);
                }

                $batch->markConfirmed($imported, $this->clock->now()->setTimezone(new \DateTimeZone('UTC')));
                $this->audit->record($batch->getUser(), 'import.confirmed', 'import_batch', $batch->getId(),
                    ['accountId' => $account->getId()->toRfc4122(), 'imported' => $imported]);

                return ConfirmOutput::from($batch);
            });
        } catch (ImportNotEditable $e) {
            throw new CodedConflict($e->problemCode, $e->getMessage(), $e);
        }
        // after the commit: the file is no longer needed
        $this->files->remove($batch->getId());

        return $output;
    }

    private function transactionFor(ImportBatch $batch, ImportRow $row): Transaction
    {
        $amount = BigDecimal::of((string) $row->getAmount());
        $date = $row->getTransactionDate();
        $fingerprint = $row->getFingerprint();
        if (null === $date || null === $fingerprint) {
            throw new \LogicException('A VALID row always has a date and a fingerprint.');
        }
        $type = $amount->isNegative() ? TransactionType::EXPENSE : TransactionType::INCOME;
        $category = $row->getCategory();
        // the category may have been archived since the review: import without it, instead of failing
        if (null !== $category && ($category->isArchived() || $category->getKind()->value !== $type->value)) {
            $category = null;
        }

        return Transaction::imported($batch->getUser(), $batch->getAccount(), $category, $type,
            Money::of($amount->abs(), $batch->getAccount()->getCurrency()), $date, $row->getDescription(), $fingerprint);
    }
}
