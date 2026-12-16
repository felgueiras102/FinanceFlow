<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

enum TransactionStatus: string
{
    case CONFIRMED = 'CONFIRMED';
    case REVERSED = 'REVERSED';
}
