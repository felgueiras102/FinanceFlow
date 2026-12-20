<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportBatch;

/** Response of POST /imports/{id}/confirm. The same on every call. */
final readonly class ConfirmOutput
{
    public function __construct(public string $id, public string $status, public int $imported)
    {
    }

    public static function from(ImportBatch $batch): self
    {
        return new self($batch->getId()->toRfc4122(), $batch->getStatus()->value, $batch->getImportedRows());
    }
}
