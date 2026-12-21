<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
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

    /**
     * Whether another active category of the user, with the same kind and the same parent, already
     * has this name. Case, accents and spacing are ignored: "Lazer" and " lazer" are the same.
     */
    public function nameTaken(User $user, CategoryKind $kind, ?Category $parent, string $name, ?Category $except = null): bool
    {
        $qb = $this->createQueryBuilder('c')
            ->andWhere('c.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->andWhere('c.kind = :kind')->setParameter('kind', $kind)
            ->andWhere('c.archived = false');
        if (null === $parent) {
            $qb->andWhere('c.parent IS NULL');
        } else {
            $qb->andWhere('c.parent = :parent')->setParameter('parent', $parent->getId(), UuidType::NAME);
        }

        /** @var list<Category> $siblings */
        $siblings = $qb->getQuery()->getResult();
        $wanted = self::normalize($name);
        foreach ($siblings as $sibling) {
            if ($sibling !== $except && self::normalize($sibling->getName()) === $wanted) {
                return true;
            }
        }

        return false;
    }

    private static function normalize(string $name): string
    {
        $folded = transliterator_transliterate('Any-Latin; Latin-ASCII; Lower()', $name);

        return preg_replace('/\s+/u', ' ', trim(false === $folded ? mb_strtolower($name) : $folded)) ?? '';
    }
}
