<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Goals\Domain\GoalNotActive;
use App\Goals\Domain\SavingsGoal;
use App\Goals\Infrastructure\SavingsGoalRepository;
use App\Identity\Domain\User;
use App\Ledger\Infrastructure\AccountRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

/** Uma contribuição é uma alocação virtual: não cria transações nem mexe no saldo da conta. */
final readonly class ContributeToGoal
{
    public function __construct(
        private SavingsGoalRepository $goals,
        private AccountRepository $accounts,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, Uuid $goalId, ContributeInput $in): SavingsGoal
    {
        // Connection::transactional e não EntityManager::wrapInTransaction: este fecha o EntityManager
        // em qualquer exceção, incluindo os 404/409 que são respostas normais
        return $this->em->getConnection()->transactional(function () use ($user, $goalId, $in): SavingsGoal {
            // com a linha bloqueada, o estado e o total lidos a seguir estão atualizados
            $goal = $this->goals->findOwnedForUpdate($goalId, $user) ?? throw new NotFoundHttpException('Savings goal not found.');
            // conta de outro utilizador → 404, e o objetivo fica como estava
            $account = $this->accounts->findOwned(Uuid::fromString($in->accountId), $user)
                ?? throw new NotFoundHttpException('Account not found.');
            $amount = MoneyFactory::fromInput($in->amount, $goal->getCurrency());

            try {
                // conta arquivada ou noutra moeda → \DomainException → 422 (ProblemDetailsListener)
                $goal->contribute($account, $amount, new \DateTimeImmutable($in->date), $in->note);
            } catch (GoalNotActive $e) {
                throw new ConflictHttpException($e->getMessage(), $e);
            }

            $this->em->flush();

            return $goal;
        });
    }
}
