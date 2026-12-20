<?php

declare(strict_types=1);

namespace App\Import\UI\Console;

use App\Import\Application\ImportBatchExpirer;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;

/** The same work as the hourly job, by hand. */
#[AsCommand(name: 'app:import:expire', description: 'Expire the import batches not confirmed within 24 hours.')]
final readonly class ExpireImportsCommand
{
    public function __construct(private ImportBatchExpirer $expirer)
    {
    }

    public function __invoke(OutputInterface $output): int
    {
        $output->writeln(\sprintf('%d batch(es) expired.', $this->expirer->run()));

        return Command::SUCCESS;
    }
}
