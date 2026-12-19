<?php

declare(strict_types=1);

namespace App\Goals\Infrastructure;

use App\Goals\Domain\GoalStatus;
use App\Goals\Domain\SavingsGoal;
use App\Identity\Domain\User;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/** @extends ServiceEntityRepository<SavingsGoal> */
final class SavingsGoalRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<SavingsGoal> */
    use FindsOwned;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, SavingsGoal::class);
    }

    /**
     * Já com as contribuições (uma só query, sem N+1 ao calcular o progresso).
     *
     * @return list<SavingsGoal> por ordem de criação
     */
    public function listFor(User $user, bool $includeCancelled): array
    {
        $qb = $this->createQueryBuilder('g')
            ->addSelect('c')->leftJoin('g.contributions', 'c')
            ->andWhere('g.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->orderBy('g.createdAt', 'ASC')->addOrderBy('g.id', 'ASC');
        if (!$includeCancelled) {
            $qb->andWhere('g.status <> :cancelled')->setParameter('cancelled', GoalStatus::CANCELLED->value);
        }

        /** @var list<SavingsGoal> $goals */
        $goals = $qb->getQuery()->getResult();

        return $goals;
    }

    /** Como o findOwned(), mas com as contribuições e as respetivas contas (para o detalhe). */
    public function findOwnedWithContributions(Uuid $id, User $owner): ?SavingsGoal
    {
        /** @var SavingsGoal|null $goal */
        $goal = $this->createQueryBuilder('g')
            ->addSelect('c', 'a')->leftJoin('g.contributions', 'c')->leftJoin('c.account', 'a')
            ->andWhere('g.id = :id')->setParameter('id', $id, UuidType::NAME)
            ->andWhere('g.user = :owner')->setParameter('owner', $owner->getId(), UuidType::NAME)
            ->getQuery()->getOneOrNullResult();

        return $goal;
    }

    /**
     * Bloqueia a linha do objetivo até ao fim da transação: duas contribuições em simultâneo não
     * podem ambas ver o objetivo ACTIVE com o total antigo. Só dentro de uma transação.
     */
    public function findOwnedForUpdate(Uuid $id, User $owner): ?SavingsGoal
    {
        /** @var SavingsGoal|null $goal */
        $goal = $this->createQueryBuilder('g')
            ->andWhere('g.id = :id')->setParameter('id', $id, UuidType::NAME)
            ->andWhere('g.user = :owner')->setParameter('owner', $owner->getId(), UuidType::NAME)
            ->getQuery()->setLockMode(LockMode::PESSIMISTIC_WRITE)->getOneOrNullResult();

        return $goal;
    }
}
