<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportNotEditable;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ImportRowStatus;
use App\Import\Infrastructure\CategorySuggester;
use App\Import\Infrastructure\DuplicateDetector;
use App\Import\Infrastructure\ImportFiles;
use App\Import\Infrastructure\ImportRowRepository;
use App\Shared\UI\Http\CodedConflict;
use Brick\Money\Currency;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Validator\ConstraintViolation;
use Symfony\Component\Validator\ConstraintViolationList;
use Symfony\Component\Validator\Exception\ValidationFailedException;

/**
 * Step 2 of the import: reads every record of the file with the mapping, creates one ImportRow per
 * record, marks the duplicates and suggests categories. Mapping again replaces the rows.
 */
final readonly class MapImportBatch
{
    private const int CHUNK = 500;

    public function __construct(
        private EntityManagerInterface $em,
        private CsvFileInspector $inspector,
        private ImportRowParser $parser,
        private ImportFiles $files,
        private ImportRowRepository $rows,
        private DuplicateDetector $duplicates,
        private CategorySuggester $suggester,
        private ClockInterface $clock,
        // each mapping reads the whole file again
        private RateLimiterFactoryInterface $csvMappingLimiter,
    ) {
    }

    public function __invoke(ImportBatch $batch, MappingInput $m): ImportBatch
    {
        $limit = $this->csvMappingLimiter->create($batch->getOwnerId()->toRfc4122())->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()), 'Too many mappings. Try again later.');
        }

        try {
            return $this->em->wrapInTransaction(function () use ($batch, $m): ImportBatch {
                // waits for a confirmation or another mapping of the same batch, and reads its result
                $this->em->refresh($batch, LockMode::PESSIMISTIC_WRITE);
                // a discard committed while this request waited deleted the batch; refresh() leaves it as it was
                if (false === $this->em->getConnection()->fetchOne('SELECT 1 FROM import_batch WHERE id = ?', [$batch->getId()->toRfc4122()])) {
                    throw new NotFoundHttpException('Import not found.');
                }
                $batch->assertNotExpired($this->clock->now());
                $batch->applyMapping($m->toArray());

                $path = $this->files->path($batch->getId());
                if (!is_file($path)) {
                    throw new CodedConflict('IMPORT_FILE_MISSING', 'The uploaded file is no longer available.');
                }
                $this->assertColumnsExist($path, $batch, $m);

                $this->em->getConnection()->executeStatement('DELETE FROM import_row WHERE batch_id = ?', [$batch->getId()->toRfc4122()]);
                $total = $this->createRows($path, $batch, $m);

                $this->duplicates->mark($batch->getId(), $batch->getAccount()->getId());
                $this->suggester->suggest($batch->getId(), $batch->getOwnerId());

                $counts = $this->rows->countByStatus($batch);
                $batch->markValidated(
                    total: $total,
                    valid: $counts[ImportRowStatus::VALID->value] ?? 0,
                    invalid: $counts[ImportRowStatus::INVALID->value] ?? 0,
                    duplicate: $counts[ImportRowStatus::DUPLICATE->value] ?? 0,
                );

                return $batch;
            });
        } catch (ImportNotEditable $e) {
            throw new CodedConflict($e->problemCode, $e->getMessage(), $e);
        }
    }

    /** @return int the number of rows created */
    private function createRows(string $path, ImportBatch $batch, MappingInput $m): int
    {
        $accountId = $batch->getAccount()->getId();
        $fractionDigits = Currency::of($batch->getAccount()->getCurrency())->getDefaultFractionDigits();

        $total = 0;
        $pending = [];
        foreach ($this->inspector->records($path, $batch->getDelimiter(), $batch->getEncoding()) as $number => $cells) {
            if (1 === $number && $m->hasHeader) {
                continue;
            }
            ++$total;
            $row = ImportRow::parsed($batch, $accountId, $number, $cells,
                $this->parser->parse($cells, $m, $fractionDigits, $batch->getAccount()->getOpeningDate()));
            $this->em->persist($row);
            $pending[] = $row;
            if (\count($pending) >= self::CHUNK) {
                $this->flushRows($pending);
                $pending = [];
            }
        }
        $this->flushRows($pending);

        return $total;
    }

    /**
     * Detaches the rows after the INSERT, so that memory stays flat with 10 000 rows. clear() would
     * also detach the batch and the user.
     *
     * @param list<ImportRow> $rows
     */
    private function flushRows(array $rows): void
    {
        $this->em->flush();
        foreach ($rows as $row) {
            $this->em->detach($row);
        }
    }

    private function assertColumnsExist(string $path, ImportBatch $batch, MappingInput $m): void
    {
        $first = $this->inspector->preview($path, $batch->getDelimiter(), $batch->getEncoding(), 1)[0] ?? [];
        foreach ($m->columns() as $field => $column) {
            if (null !== $column && $column >= \count($first)) {
                $message = \sprintf('The file has %d column(s): use a column from 0 to %d.', \count($first), max(0, \count($first) - 1));

                throw new UnprocessableEntityHttpException('The request contains invalid fields.', new ValidationFailedException($m, new ConstraintViolationList([new ConstraintViolation($message, $message, [], $m, $field, $column)])));
            }
        }
    }
}
