<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;

/** Response of POST /imports/csv. */
final readonly class UploadOutput
{
    /** @param list<list<string>> $preview */
    public function __construct(
        public string $id,
        public string $status,
        public string $filename,
        public string $encoding,
        public string $delimiter,
        public int $totalRows,
        // the first 5 records, in UTF-8
        public array $preview,
    ) {
    }

    /** @param list<list<string>> $preview */
    public static function from(ImportBatch $batch, array $preview): self
    {
        return new self(
            id: $batch->getId()->toRfc4122(),
            status: $batch->getStatus()->value,
            filename: $batch->getFilename(),
            encoding: $batch->getEncoding(),
            delimiter: $batch->getDelimiter(),
            totalRows: $batch->getTotalRows(),
            preview: $preview,
        );
    }
}
