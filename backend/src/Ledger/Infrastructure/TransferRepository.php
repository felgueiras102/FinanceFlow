<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Transfer;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\Tools\Pagination\Paginator;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Transfer> */
final class TransferRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<Transfer> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Transfer::class);
    }

    /** @return Paginator<Transfer> as mais recentes primeiro, com as pernas */
    public function search(User $user, int $page, int $limit): Paginator
    {
        $qb = $this->createQueryBuilder('t')
            ->addSelect('l')
            ->leftJoin('t.legs', 'l')
            ->andWhere('t.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->orderBy('t.transferDate', 'DESC')
            ->addOrderBy('t.id', 'DESC')   // desempate: ordem estável entre páginas
            ->setFirstResult(($page - 1) * $limit)
            ->setMaxResults($limit);

        /** @var Paginator<Transfer> $result */
        $result = new Paginator($qb, fetchJoinCollection: true);

        return $result;
    }
}
