<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Budgeting\Application\BudgetOutput;
use App\Goals\Application\SavingsGoalOutput;

/** GET /dashboard. */
final readonly class DashboardOutput
{
    /**
     * @param list<TopCategoryOutput>       $topCategories      até 5, por total decrescente
     * @param list<BudgetOutput>            $budgetsAtRisk      do mês atual, percent >= 80, por percent decrescente
     * @param list<RecentTransactionOutput> $recentTransactions até 10, da mais recente para a mais antiga
     * @param list<SavingsGoalOutput>       $goals              ACTIVE e ACHIEVED, por ordem de criação
     */
    public function __construct(
        public PeriodOutput $period,
        public string $currency,
        // saldo atual de todas as contas (arquivadas incluídas) na moeda base
        public string $totalBalance,
        public string $income,
        public string $expense,
        public string $net,
        public array $topCategories,
        public array $budgetsAtRisk,
        public array $recentTransactions,
        public array $goals,
    ) {
    }
}
