<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http\Fixtures;

use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionType;
use Doctrine\ORM\Event\PostPersistEventArgs;
use Doctrine\ORM\Event\PostUpdateEventArgs;

/**
 * Simula uma falha a meio do flush(): os eventos post* correm depois do INSERT/UPDATE de cada
 * entidade, por isso nessa altura já há linhas escritas na transação de base de dados.
 */
final readonly class FailingLegListener
{
    public function __construct(private TransactionType $legType)
    {
    }

    public function postPersist(PostPersistEventArgs $args): void
    {
        $this->failOn($args->getObject());
    }

    public function postUpdate(PostUpdateEventArgs $args): void
    {
        $this->failOn($args->getObject());
    }

    private function failOn(object $entity): void
    {
        if ($entity instanceof Transaction && $entity->getType() === $this->legType) {
            throw new \RuntimeException('Simulated failure while writing a transfer leg.');
        }
    }
}
