<?php

declare(strict_types=1);

namespace App\Ledger\UI\Console;

use App\Ledger\Application\Recurrence\RecurringTransactionGenerator;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;

/** O mesmo trabalho do job de hora a hora, à mão. Útil para testar e no teste de concorrência. */
#[AsCommand(name: 'app:recurrence:run-once', description: 'Generate the due recurring transactions once.')]
final readonly class RunRecurrenceOnceCommand
{
    public function __construct(private RecurringTransactionGenerator $generator)
    {
    }

    public function __invoke(OutputInterface $output): int
    {
        $output->writeln(\sprintf('Created %d transaction(s).', $this->generator->run()));

        return Command::SUCCESS;
    }
}
