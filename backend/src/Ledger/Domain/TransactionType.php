<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

enum TransactionType: string
{
    case INCOME = 'INCOME';
    case EXPENSE = 'EXPENSE';
    case TRANSFER_IN = 'TRANSFER_IN';
    case TRANSFER_OUT = 'TRANSFER_OUT';

    public function isTransferLeg(): bool
    {
        return self::TRANSFER_IN === $this || self::TRANSFER_OUT === $this;
    }
}
