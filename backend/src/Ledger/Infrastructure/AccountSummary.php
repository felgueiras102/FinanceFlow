<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use Brick\Money\Money;

/** O que o AccountBalances calcula para uma conta. */
final readonly class AccountSummary
{
    public function __construct(public Money $balance, public int $transactions)
    {
    }
}
