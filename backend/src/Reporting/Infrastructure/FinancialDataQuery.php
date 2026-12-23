<?php

declare(strict_types=1);

namespace App\Reporting\Infrastructure;

use App\Identity\Application\HasFinancialDataQuery;
use App\Identity\Domain\User;
use Doctrine\DBAL\Connection;

/** Só estas três tabelas: tudo o resto que tem valores (transações, recorrências...) precisa de uma conta. */
final readonly class FinancialDataQuery implements HasFinancialDataQuery
{
    public function __construct(private Connection $conn)
    {
    }

    public function forUser(User $user): bool
    {
        return (bool) $this->conn->fetchOne(
            <<<'SQL'
                SELECT EXISTS (SELECT 1 FROM account WHERE user_id = :user)
                    OR EXISTS (SELECT 1 FROM budget WHERE user_id = :user)
                    OR EXISTS (SELECT 1 FROM savings_goal WHERE user_id = :user)
                SQL,
            ['user' => $user->getId()->toRfc4122()],
        );
    }
}
