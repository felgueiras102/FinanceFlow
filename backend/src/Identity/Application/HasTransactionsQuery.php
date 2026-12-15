<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\User;

interface HasTransactionsQuery
{
    public function forUser(User $user): bool;
}
