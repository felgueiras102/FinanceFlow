<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Application\HasTransactionsQuery;
use App\Identity\Domain\User;
use App\Ledger\Domain\Transaction;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Transaction> */
final class TransactionRepository extends ServiceEntityRepository implements HasTransactionsQuery
{
    /** @use FindsOwned<Transaction> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Transaction::class);
    }

    public function forUser(User $user): bool
    {
        return null !== $this->createQueryBuilder('t')->select('t.id')
            ->andWhere('t.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->setMaxResults(1)
            ->getQuery()->getOneOrNullResult();
    }
}
