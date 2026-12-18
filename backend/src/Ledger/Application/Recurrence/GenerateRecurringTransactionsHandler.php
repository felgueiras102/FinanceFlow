<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use Psr\Log\LoggerInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

#[AsMessageHandler]
final readonly class GenerateRecurringTransactionsHandler
{
    public function __construct(private RecurringTransactionGenerator $generator, private LoggerInterface $logger)
    {
    }

    public function __invoke(GenerateRecurringTransactions $message): void
    {
        $this->logger->info('Recurring transactions generated', ['created' => $this->generator->run()]);
    }
}
