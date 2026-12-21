<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Account> */
final class AccountRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<Account> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Account::class);
    }

    /**
     * Pela ordem em que foram criadas. O id (UUID v7, ordenado no tempo) desempata as criadas no
     * mesmo instante.
     *
     * @return list<Account>
     */
    public function listFor(User $user, bool $includeArchived): array
    {
        $qb = $this->createQueryBuilder('a')
            ->andWhere('a.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->orderBy('a.createdAt', 'ASC')
            ->addOrderBy('a.id', 'ASC');
        if (!$includeArchived) {
            $qb->andWhere('a.archived = false');
        }

        /** @var list<Account> $accounts */
        $accounts = $qb->getQuery()->getResult();

        return $accounts;
    }
}
