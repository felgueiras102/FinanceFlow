<?php

declare(strict_types=1);

namespace App\Import\UI\Console;

use App\Import\Application\ConfirmImport;
use App\Import\Infrastructure\ImportBatchRepository;
use Symfony\Component\Console\Attribute\Argument;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\DependencyInjection\Attribute\When;
use Symfony\Component\Uid\Uuid;

/** Confirms a batch outside HTTP. Used by the concurrency test, which runs it in parallel processes. */
#[When(env: 'dev')]
#[When(env: 'test')]
#[AsCommand(name: 'app:import:confirm', description: 'Confirm an import batch (dev and test only).')]
final readonly class ConfirmImportCommand
{
    public function __construct(private ImportBatchRepository $batches, private ConfirmImport $confirm)
    {
    }

    public function __invoke(OutputInterface $output, #[Argument(description: 'The batch id')] string $batchId): int
    {
        $batch = Uuid::isValid($batchId) ? $this->batches->find(Uuid::fromString($batchId)) : null;
        if (null === $batch) {
            $output->writeln('Import batch not found.');

            return Command::FAILURE;
        }
        $result = ($this->confirm)($batch);
        $output->writeln(\sprintf('%s: %d transaction(s) imported.', $result->status, $result->imported));

        return Command::SUCCESS;
    }
}
