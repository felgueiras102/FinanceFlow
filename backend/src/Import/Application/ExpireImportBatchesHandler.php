<?php

declare(strict_types=1);

namespace App\Import\Application;

use Psr\Log\LoggerInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

#[AsMessageHandler]
final readonly class ExpireImportBatchesHandler
{
    public function __construct(private ImportBatchExpirer $expirer, private LoggerInterface $logger)
    {
    }

    public function __invoke(ExpireImportBatches $message): void
    {
        $this->logger->info('Import batches expired', ['expired' => $this->expirer->run()]);
    }
}
