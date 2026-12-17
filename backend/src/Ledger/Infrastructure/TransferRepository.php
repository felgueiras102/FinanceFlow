<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Application\Transfer\TransferFilter;
use App\Ledger\Domain\Transfer;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Types\Types;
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

    /**
     * Sem os estornos: a original já aparece como "Estornada", e o estorno só a anula.
     *
     * @return Paginator<Transfer> as mais recentes primeiro, com as pernas
     */
    public function search(User $user, TransferFilter $filter): Paginator
    {
        $qb = $this->createQueryBuilder('t')
            ->addSelect('l')
            ->leftJoin('t.legs', 'l')
            ->andWhere('t.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->andWhere('t.reversalOf IS NULL')
            ->orderBy('t.transferDate', 'DESC')
            ->addOrderBy('t.id', 'DESC')   // desempate: ordem estável entre páginas
            ->setFirstResult(($filter->page - 1) * $filter->limit)
            ->setMaxResults($filter->limit);

        if ($filter->accountId) {
            $qb->andWhere('t.fromAccount = :account OR t.toAccount = :account')
                ->setParameter('account', $filter->accountId, UuidType::NAME);
        }
        if ($filter->from) {
            $qb->andWhere('t.transferDate >= :from')->setParameter('from', new \DateTimeImmutable($filter->from), Types::DATE_IMMUTABLE);
        }
        if ($filter->to) {
            $qb->andWhere('t.transferDate <= :to')->setParameter('to', new \DateTimeImmutable($filter->to), Types::DATE_IMMUTABLE);
        }

        /** @var Paginator<Transfer> $result */
        $result = new Paginator($qb, fetchJoinCollection: true);

        return $result;
    }
}
