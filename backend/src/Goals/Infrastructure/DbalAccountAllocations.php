<?php

declare(strict_types=1);

namespace App\Goals\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Application\Account\AccountAllocations;
use Doctrine\DBAL\Connection;

/** Soma as contribuições dos objetivos ACTIVE e ACHIEVED por conta. Cancelar um objetivo liberta o dinheiro. */
final readonly class DbalAccountAllocations implements AccountAllocations
{
    public function __construct(private Connection $conn)
    {
    }

    public function byAccount(User $user): array
    {
        /** @var array<string, numeric-string> $allocated */
        $allocated = $this->conn->fetchAllKeyValue(
            <<<'SQL'
                SELECT gc.account_id, SUM(gc.amount)
                  FROM goal_contribution gc
                  JOIN savings_goal g ON g.id = gc.goal_id
                 WHERE g.user_id = :user
                   AND g.status IN ('ACTIVE', 'ACHIEVED')
                 GROUP BY gc.account_id
                SQL,
            ['user' => $user->getId()->toRfc4122()],
        );

        return $allocated;
    }
}
