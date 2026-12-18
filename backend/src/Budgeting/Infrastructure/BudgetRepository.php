<?php

declare(strict_types=1);

namespace App\Budgeting\Infrastructure;

use App\Budgeting\Domain\Budget;
use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Budget> */
final class BudgetRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<Budget> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Budget::class);
    }

    /** @return list<Budget> os orçamentos do mês, já com a categoria (sem N+1 ao serializar o nome) */
    public function findForMonth(User $user, \DateTimeImmutable $periodStart): array
    {
        /** @var list<Budget> $budgets */
        $budgets = $this->createQueryBuilder('b')
            ->addSelect('c')->join('b.category', 'c')
            ->andWhere('b.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->andWhere('b.periodStart = :start')->setParameter('start', $periodStart, Types::DATE_IMMUTABLE)
            ->orderBy('c.name', 'ASC')
            ->getQuery()->getResult();

        return $budgets;
    }

    public function existsFor(User $user, Category $category, \DateTimeImmutable $periodStart): bool
    {
        return null !== $this->createQueryBuilder('b')->select('b.id')
            ->andWhere('b.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->andWhere('b.category = :category')->setParameter('category', $category->getId(), UuidType::NAME)
            ->andWhere('b.periodStart = :start')->setParameter('start', $periodStart, Types::DATE_IMMUTABLE)
            ->setMaxResults(1)
            ->getQuery()->getOneOrNullResult();
    }
}
