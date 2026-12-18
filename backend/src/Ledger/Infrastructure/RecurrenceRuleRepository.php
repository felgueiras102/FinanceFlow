<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Recurrence\RecurrenceStatus;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<RecurrenceRule> */
final class RecurrenceRuleRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<RecurrenceRule> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, RecurrenceRule::class);
    }

    /** @return list<RecurrenceRule> pela próxima ocorrência (as terminadas no fim), já com a conta e a categoria */
    public function listFor(User $user, ?RecurrenceStatus $status): array
    {
        $qb = $this->createQueryBuilder('r')
            ->addSelect('a', 'c')->join('r.account', 'a')->join('r.category', 'c')
            ->andWhere('r.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->addOrderBy('CASE WHEN r.nextOccurrenceDate IS NULL THEN 1 ELSE 0 END', 'ASC')
            ->addOrderBy('r.nextOccurrenceDate', 'ASC')
            ->addOrderBy('r.id', 'ASC');
        if (null !== $status) {
            $qb->andWhere('r.status = :status')->setParameter('status', $status);
        }

        /** @var list<RecurrenceRule> $rules */
        $rules = $qb->getQuery()->getResult();

        return $rules;
    }

    /**
     * Regras ativas com ocorrências até $horizon, de todos os utilizadores.
     *
     * Só para o gerador (job de sistema): é o único sítio onde se lê sem filtrar por utilizador, de propósito.
     *
     * @return list<RecurrenceRule>
     */
    public function findDue(\DateTimeImmutable $horizon): array
    {
        /** @var list<RecurrenceRule> $rules */
        $rules = $this->createQueryBuilder('r')
            ->addSelect('u', 'a')->join('r.user', 'u')->join('r.account', 'a')
            ->andWhere('r.status = :active')->setParameter('active', RecurrenceStatus::ACTIVE)
            ->andWhere('r.nextOccurrenceDate <= :horizon')->setParameter('horizon', $horizon, Types::DATE_IMMUTABLE)
            ->addOrderBy('r.id', 'ASC')
            ->getQuery()->getResult();

        return $rules;
    }
}
