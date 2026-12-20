<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;

/** Response of PUT /imports/{id}/mapping. */
final readonly class MappingOutput
{
    public function __construct(
        public string $id,
        public string $status,
        // data rows, without the header
        public int $totalRows,
        public int $validRows,
        public int $invalidRows,
        public int $duplicateRows,
    ) {
    }

    public static function from(ImportBatch $batch): self
    {
        return new self(
            id: $batch->getId()->toRfc4122(),
            status: $batch->getStatus()->value,
            totalRows: $batch->getTotalRows(),
            validRows: $batch->getValidRows(),
            invalidRows: $batch->getInvalidRows(),
            duplicateRows: $batch->getDuplicateRows(),
        );
    }
}
