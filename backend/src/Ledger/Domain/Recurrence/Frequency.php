<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

enum Frequency: string
{
    case DAILY = 'DAILY';
    case WEEKLY = 'WEEKLY';
    case MONTHLY = 'MONTHLY';
    case YEARLY = 'YEARLY';

    /** Só as regras mensais e anuais escolhem o dia do mês. */
    public function usesDayOfMonth(): bool
    {
        return self::MONTHLY === $this || self::YEARLY === $this;
    }
}
