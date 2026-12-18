<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure\Scheduler;

use App\Ledger\Application\Recurrence\GenerateRecurringTransactions;
use Symfony\Component\Scheduler\Attribute\AsSchedule;
use Symfony\Component\Scheduler\RecurringMessage;
use Symfony\Component\Scheduler\Schedule;
use Symfony\Component\Scheduler\ScheduleProviderInterface;

/**
 * Schedule "default", consumido pelo serviço worker (messenger:consume scheduler_default).
 * As opções (stateful, só a última execução perdida) estão em config/packages/scheduler.yaml.
 */
#[AsSchedule]
final readonly class LedgerSchedule implements ScheduleProviderInterface
{
    public function getSchedule(): Schedule
    {
        return (new Schedule())->add(RecurringMessage::every('1 hour', new GenerateRecurringTransactions()));
    }
}
