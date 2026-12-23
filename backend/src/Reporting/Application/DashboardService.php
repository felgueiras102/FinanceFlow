<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Budgeting\Application\BudgetOutput;
use App\Budgeting\Application\BudgetOverview;
use App\Goals\Application\SavingsGoalOutput;
use App\Goals\Infrastructure\SavingsGoalRepository;
use App\Identity\Domain\User;
use App\Ledger\Infrastructure\AccountBalances;
use App\Reporting\Domain\ReportPeriod;
use App\Reporting\Infrastructure\DashboardQueries;
use App\Reporting\Infrastructure\PeriodTotalsQuery;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Money\Money;

/**
 * Compõe o dashboard a partir dos serviços dos outros módulos. O número de queries é fixo (~7),
 * seja qual for o volume de dados: saldos, totais, top de categorias, orçamentos (2), objetivos e
 * últimas transações.
 */
final readonly class DashboardService
{
    /** O mesmo limiar dos alertas de orçamento. */
    public const int BUDGET_AT_RISK_PERCENT = 80;
    private const int TOP_CATEGORIES = 5;
    private const int RECENT_TRANSACTIONS = 10;

    public function __construct(
        private AccountBalances $balances,
        private PeriodTotalsQuery $totals,
        private DashboardQueries $queries,
        private BudgetOverview $budgets,
        private SavingsGoalRepository $goals,
    ) {
    }

    /** @param \DateTimeImmutable $today hoje no fuso do utilizador: os orçamentos em risco são sempre os do mês atual */
    public function build(User $user, ReportPeriod $period, \DateTimeImmutable $today): DashboardOutput
    {
        $currency = $user->getBaseCurrency();
        $totals = $this->totals->totals($user, $period);

        return new DashboardOutput(
            period: PeriodOutput::from($period),
            currency: $currency,
            totalBalance: MoneyFactory::toApi($this->totalBalance($user, $currency)),
            income: MoneyFactory::toApi($totals->income),
            expense: MoneyFactory::toApi($totals->expense),
            net: MoneyFactory::toApi($totals->net()),
            topCategories: array_map(
                static fn (array $row): TopCategoryOutput => new TopCategoryOutput($row['category_id'], $row['name'], MoneyFactory::toApi(Money::of($row['total'], $currency))),
                $this->queries->topExpenseCategories($user, $period, self::TOP_CATEGORIES),
            ),
            budgetsAtRisk: $this->budgetsAtRisk($user, $today),
            recentTransactions: array_map(
                static fn (array $row): RecentTransactionOutput => new RecentTransactionOutput(
                    $row['id'], $row['date'], $row['description'], $row['type'],
                    MoneyFactory::toApi(Money::of($row['amount'], $row['currency'])), $row['currency'], $row['status'],
                    $row['account_id'], $row['account_name'], $row['category_id'], $row['category_name'],
                ),
                $this->queries->recentTransactions($user, self::RECENT_TRANSACTIONS),
            ),
            goals: array_map(SavingsGoalOutput::from(...), $this->goals->listFor($user, includeCancelled: false)),
        );
    }

    /**
     * Só as contas na moeda base. Em v1 são todas, mas pode haver utilizadores antigos que mudaram a
     * moeda base depois de criarem contas, e somar moedas diferentes não faz sentido (o AccountBalances::totalFor() falharia).
     */
    private function totalBalance(User $user, string $currency): Money
    {
        $total = Money::zero($currency);
        foreach ($this->balances->forUser($user) as $balance) {
            if ($balance->getCurrency()->getCurrencyCode() === $currency) {
                $total = $total->plus($balance);
            }
        }

        return $total;
    }

    /** @return list<BudgetOutput> */
    private function budgetsAtRisk(User $user, \DateTimeImmutable $today): array
    {
        $atRisk = array_values(array_filter(
            $this->budgets->forMonth($user, $today),
            static fn (BudgetOutput $b): bool => $b->percent >= self::BUDGET_AT_RISK_PERCENT,
        ));
        usort($atRisk, static fn (BudgetOutput $a, BudgetOutput $b): int => $b->percent <=> $a->percent);

        return $atRisk;
    }
}
