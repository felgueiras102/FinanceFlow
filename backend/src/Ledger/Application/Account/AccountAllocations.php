<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use App\Identity\Domain\User;

/**
 * Quanto de cada conta está reservado (por exemplo, para objetivos de poupança).
 *
 * Definida aqui, do lado de quem a usa, para o Ledger não depender do módulo que tem os dados
 * (a implementação é o Goals\Infrastructure\DbalAccountAllocations).
 */
interface AccountAllocations
{
    /** @return array<string, numeric-string> id da conta (RFC 4122) => montante alocado ("150.0000"); as contas sem alocações não aparecem */
    public function byAccount(User $user): array;
}
