<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

enum CategoryKind: string
{
    case INCOME = 'INCOME';
    case EXPENSE = 'EXPENSE';
}
