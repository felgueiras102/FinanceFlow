<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

enum AccountType: string
{
    case CHECKING = 'CHECKING';
    case SAVINGS = 'SAVINGS';
    case CASH = 'CASH';
    case CREDIT_CARD = 'CREDIT_CARD';

    /** As contas num banco com IBAN. O dinheiro e os cartões não têm. */
    public function hasIban(): bool
    {
        return self::CHECKING === $this || self::SAVINGS === $this;
    }
}
