<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;

/** One batch in GET /imports. */
final readonly class ImportListItemOutput
{
    public function __construct(
        public string $id,
        public string $filename,
        public string $accountId,
        public string $status,
        public string $createdAt,
        public int $totalRows,
        public int $valid,
        public int $invalid,
        public int $duplicate,
        public int $imported,
    ) {
    }

    public static function from(ImportBatch $batch): self
    {
        return new self(
            id: $batch->getId()->toRfc4122(),
            filename: $batch->getFilename(),
            accountId: $batch->getAccount()->getId()->toRfc4122(),
            status: $batch->getStatus()->value,
            createdAt: $batch->getCreatedAt()->format(\DATE_ATOM),
            totalRows: $batch->getTotalRows(),
            valid: $batch->getValidRows(),
            invalid: $batch->getInvalidRows(),
            duplicate: $batch->getDuplicateRows(),
            imported: $batch->getImportedRows(),
        );
    }
}
