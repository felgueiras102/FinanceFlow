<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use Psr\Log\LoggerInterface;
use Symfony\Component\Filesystem\Exception\IOException;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\Uid\Uuid;

/** Uploaded CSV files, named after the batch id and kept outside public/. */
final readonly class ImportFiles
{
    public function __construct(
        private string $importsDir,
        private LoggerInterface $logger,
        private Filesystem $fs = new Filesystem(),
    ) {
    }

    public function path(Uuid $batchId): string
    {
        return $this->importsDir.'/'.$batchId->toRfc4122().'.csv';
    }

    /** Never uses the client file name. */
    public function store(UploadedFile $file, Uuid $batchId): void
    {
        $file->move($this->importsDir, $batchId->toRfc4122().'.csv');
    }

    /**
     * Ignores files that do not exist. A file that cannot be deleted is logged and left for the
     * hourly sweep (ImportBatchExpirer), so that the caller's change is not lost.
     *
     * @return bool false when a file could not be deleted
     */
    public function remove(Uuid ...$batchIds): bool
    {
        try {
            $this->fs->remove(array_map($this->path(...), $batchIds));

            return true;
        } catch (IOException $e) {
            $this->logger->warning('Import file could not be deleted', ['exception' => $e]);

            return false;
        }
    }

    /** @return array<string, int> batch id => modification time, of the files in the folder */
    public function list(): array
    {
        $files = [];
        foreach (glob($this->importsDir.'/*.csv') ?: [] as $path) {
            $id = basename($path, '.csv');
            if (Uuid::isValid($id)) {
                $files[$id] = (int) filemtime($path);
            }
        }

        return $files;
    }
}
