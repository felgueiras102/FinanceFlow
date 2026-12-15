<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure;

use App\Identity\Application\HasTransactionsQuery;
use App\Identity\Domain\User;

/** Provisório: substituir na M3 por uma implementação que consulta as transações. */
final class NoTransactionsYet implements HasTransactionsQuery
{
    public function forUser(User $user): bool
    {
        return false;
    }
}
