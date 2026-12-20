<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use App\Identity\Domain\User;
use App\Import\Domain\ImportBatch;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\Tools\Pagination\Paginator;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<ImportBatch> */
final class ImportBatchRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<ImportBatch> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ImportBatch::class);
    }

    /** @return Paginator<ImportBatch> newest first */
    public function pageFor(User $user, int $page, int $limit): Paginator
    {
        $qb = $this->createQueryBuilder('b')
            ->andWhere('b.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->orderBy('b.createdAt', 'DESC')
            ->addOrderBy('b.id', 'DESC')
            ->setFirstResult(($page - 1) * $limit)
            ->setMaxResults($limit);

        /** @var Paginator<ImportBatch> $result */
        $result = new Paginator($qb, fetchJoinCollection: false);

        return $result;
    }
}
