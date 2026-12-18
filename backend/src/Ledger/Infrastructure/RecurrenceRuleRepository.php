<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Domain\User;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Recurrence\RecurrenceStatus;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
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
}
