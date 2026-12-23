<?php

declare(strict_types=1);

namespace App\Demo\UI\Console;

use App\Demo\Application\DemoSeeder;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Style\SymfonyStyle;

/** As credenciais da demonstração são públicas (README): só para ambientes de desenvolvimento e de demonstração. */
#[AsCommand(name: 'app:demo:seed', description: 'Create the demo user with 12 months of synthetic data.')]
final readonly class DemoSeedCommand
{
    public function __construct(private DemoSeeder $seeder)
    {
    }

    public function __invoke(
        SymfonyStyle $io,
        #[Option('Delete the demo user and all its data first')] bool $reset = false,
        #[Option('Like --reset, but does nothing if the demo user was already created today')] bool $daily = false,
        #[Option('Last day of data (Y-m-d). The same day always gives the same data. Default: today')] ?string $until = null,
    ): int {
        $timezone = new \DateTimeZone(DemoSeeder::TIMEZONE);
        $day = null === $until ? new \DateTimeImmutable('today', $timezone) : \DateTimeImmutable::createFromFormat('!Y-m-d', $until, $timezone);
        // o PHP aceita 2026-02-31 e dá 3 de março: só serve se voltar a dar o mesmo texto
        if (false === $day || (null !== $until && $day->format('Y-m-d') !== $until)) {
            $io->error('--until must be a valid date such as 2026-12-31.');

            return Command::INVALID;
        }

        if ($daily && $this->seeder->demoUserCreatedSince(new \DateTimeImmutable('today', $timezone))) {
            $io->success('The demo data is already from today.');

            return Command::SUCCESS;
        }

        if (!$reset && !$daily && $this->seeder->demoUserExists()) {
            $io->error('The demo user already exists. Use --reset to delete it and start over.');

            return Command::FAILURE;
        }

        $created = $this->seeder->seed($day);
        $io->success(\sprintf('Demo data created: %d transactions and %d transfers.', $created['transactions'], $created['transfers']));

        return Command::SUCCESS;
    }
}
