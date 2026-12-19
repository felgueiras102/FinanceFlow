<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Identity\Domain\User;
use App\Reporting\Domain\ReportPeriod;
use App\Reporting\Infrastructure\CashflowQuery;
use App\Reporting\Infrastructure\CategoryTotalsQuery;
use App\Reporting\Infrastructure\PeriodTotalsQuery;

final readonly class ReportService
{
    public function __construct(
        private PeriodTotalsQuery $totals,
        private CashflowQuery $cashflow,
        private CategoryTotalsQuery $categories,
    ) {
    }

    /** Duas queries: o período e o anterior (ReportPeriod::previous()). */
    public function summary(User $user, ReportPeriod $period): SummaryOutput
    {
        return SummaryOutput::from(
            $period,
            $this->totals->totals($user, $period),
            $this->totals->totals($user, $period->previous()),
            $user->getBaseCurrency(),
        );
    }

    /** @param key-of<CashflowQuery::GRANULARITY> $granularity */
    public function cashflow(User $user, ReportPeriod $period, string $granularity): CashflowOutput
    {
        return new CashflowOutput($granularity, $user->getBaseCurrency(), PeriodOutput::from($period), array_map(
            static fn (array $point): CashflowItemOutput => CashflowItemOutput::from($point['start'], $point['totals']),
            $this->cashflow->series($user, $period, $granularity),
        ));
    }

    /**
     * Uma query agrupada por categoria; a árvore (mãe = diretos + filhas) monta-se em PHP.
     *
     * @param 'INCOME'|'EXPENSE' $type
     */
    public function categories(User $user, ReportPeriod $period, string $type): CategoriesOutput
    {
        return CategoriesOutput::from($type, $user->getBaseCurrency(), $period, $this->categories->totals($user, $period, $type));
    }
}
