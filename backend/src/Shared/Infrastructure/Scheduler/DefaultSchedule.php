<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Scheduler;

use App\Import\Application\ExpireImportBatches;
use App\Ledger\Application\Recurrence\GenerateRecurringTransactions;
use Symfony\Component\Scheduler\Attribute\AsSchedule;
use Symfony\Component\Scheduler\RecurringMessage;
use Symfony\Component\Scheduler\Schedule;
use Symfony\Component\Scheduler\ScheduleProviderInterface;

/**
 * The "default" schedule, consumed by the worker service (messenger:consume scheduler_default).
 * It lists the periodic jobs of every module, so that the modules do not depend on each other.
 * The options (stateful, only the last missed run) are in config/packages/scheduler.yaml.
 */
#[AsSchedule]
final readonly class DefaultSchedule implements ScheduleProviderInterface
{
    public function getSchedule(): Schedule
    {
        return (new Schedule())
            ->add(RecurringMessage::every('1 hour', new GenerateRecurringTransactions()))
            ->add(RecurringMessage::every('1 hour', new ExpireImportBatches()));
    }
}
