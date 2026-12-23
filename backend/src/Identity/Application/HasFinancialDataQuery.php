<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\User;

/** O utilizador já tem contas, orçamentos ou objetivos, que ficam na moeda em que nasceram? */
interface HasFinancialDataQuery
{
    public function forUser(User $user): bool;
}
