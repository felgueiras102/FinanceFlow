<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

enum RecurrenceStatus: string
{
    case ACTIVE = 'ACTIVE';
    case PAUSED = 'PAUSED';
    // não há mais ocorrências: passou do endDate
    case ENDED = 'ENDED';
}
