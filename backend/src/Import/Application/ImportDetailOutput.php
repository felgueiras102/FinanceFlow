<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use Brick\Math\BigDecimal;

/** Response of GET /imports/{id}. */
final readonly class ImportDetailOutput
{
    /**
     * $totals are the sums of the VALID and IMPORTED rows (ImportRowRepository::totalsOf()).
     * $preview is only given while the batch is UPLOADED or VALIDATED (the file is deleted afterwards).
     *
     * @param array{inflow: numeric-string, outflow: numeric-string, first_date: ?string, last_date: ?string, uncategorized: int} $totals
     * @param list<ImportRow>                                                                                                     $rows
     * @param list<list<string>>|null                                                                                             $preview
     *
     * @return array<string, mixed>
     */
    public static function toArray(ImportBatch $batch, array $totals, array $rows, int $page, int $limit, int $total, ?array $preview): array
    {
        $inflow = BigDecimal::of($totals['inflow'])->toScale(2);
        $outflow = BigDecimal::of($totals['outflow'])->toScale(2);

        $output = [
            'id' => $batch->getId()->toRfc4122(),
            'status' => $batch->getStatus()->value,
            'filename' => $batch->getFilename(),
            'accountId' => $batch->getAccount()->getId()->toRfc4122(),
            'createdAt' => $batch->getCreatedAt()->format(\DATE_ATOM),
            'confirmedAt' => $batch->getConfirmedAt()?->format(\DATE_ATOM),
            'encoding' => $batch->getEncoding(),
            'delimiter' => $batch->getDelimiter(),
            'mapping' => $batch->getMapping(),
            'summary' => [
                'total' => $batch->getValidRows() + $batch->getInvalidRows() + $batch->getDuplicateRows()
                    + $batch->getSkippedRows() + $batch->getImportedRows(),
                'valid' => $batch->getValidRows(),
                'invalid' => $batch->getInvalidRows(),
                'duplicate' => $batch->getDuplicateRows(),
                'skipped' => $batch->getSkippedRows(),
                'imported' => $batch->getImportedRows(),
                'uncategorized' => $totals['uncategorized'],
                // outflow is positive: net = inflow - outflow
                'inflow' => (string) $inflow,
                'outflow' => (string) $outflow,
                'net' => (string) $inflow->minus($outflow),
                'firstDate' => $totals['first_date'],
                'lastDate' => $totals['last_date'],
            ],
        ];
        if (null !== $preview) {
            $output['preview'] = $preview;
        }
        $output['rows'] = [
            'items' => array_map(ImportRowOutput::from(...), $rows),
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
        ];

        return $output;
    }
}
