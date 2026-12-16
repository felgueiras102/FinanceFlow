<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Category> */
final class CategoryRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<Category> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Category::class);
    }

    /** @return list<Category> */
    public function listFor(User $user, bool $includeArchived): array
    {
        $qb = $this->createQueryBuilder('c')
            ->andWhere('c.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->orderBy('c.kind', 'ASC')->addOrderBy('c.name', 'ASC');
        if (!$includeArchived) {
            $qb->andWhere('c.archived = false');
        }

        /** @var list<Category> $categories */
        $categories = $qb->getQuery()->getResult();

        return $categories;
    }
}
