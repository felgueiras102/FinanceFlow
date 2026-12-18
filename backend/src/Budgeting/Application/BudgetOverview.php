<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use App\Budgeting\Domain\Budget;
use App\Budgeting\Domain\BudgetProgress;
use App\Budgeting\Infrastructure\BudgetRepository;
use App\Budgeting\Infrastructure\BudgetSpendingQuery;
use App\Identity\Domain\User;
use Brick\Money\Money;

/** Junta a cada orçamento o gasto do seu mês. Para um mês inteiro são 2 queries, seja qual for o número de orçamentos. */
final readonly class BudgetOverview
{
    public function __construct(private BudgetRepository $budgets, private BudgetSpendingQuery $spending)
    {
    }

    /** @return list<BudgetOutput> */
    public function forMonth(User $user, \DateTimeImmutable $periodStart): array
    {
        $periodStart = Budget::monthStart($periodStart);

        return $this->present($user, $periodStart, $this->budgets->findForMonth($user, $periodStart));
    }

    public function forBudget(User $user, Budget $budget): BudgetOutput
    {
        return $this->present($user, $budget->getPeriodStart(), [$budget])[0] ?? throw new \LogicException('Budget was not presented.');
    }

    /**
     * @param list<Budget> $budgets todos do mês que começa em $periodStart
     *
     * @return list<BudgetOutput>
     */
    private function present(User $user, \DateTimeImmutable $periodStart, array $budgets): array
    {
        if ([] === $budgets) {
            return [];
        }
        $spent = $this->spending->spentByCategory($user, $periodStart, $periodStart->modify('last day of this month'));

        return array_map(static function (Budget $b) use ($spent): BudgetOutput {
            $limit = $b->getLimit();
            $amount = $spent[$b->getCategory()->getId()->toRfc4122()][$b->getCurrency()] ?? '0';

            return BudgetOutput::from($b, BudgetProgress::of($limit, Money::of($amount, $limit->getCurrency())));
        }, $budgets);
    }
}
