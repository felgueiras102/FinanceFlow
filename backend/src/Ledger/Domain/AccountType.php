<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

enum AccountType: string
{
    case CHECKING = 'CHECKING';
    case SAVINGS = 'SAVINGS';
    case CASH = 'CASH';
    case CREDIT_CARD = 'CREDIT_CARD';
}
