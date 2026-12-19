<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Identity\Domain\User;
use App\Reporting\Domain\ReportPeriod;
use App\Reporting\Infrastructure\CashflowQuery;
use App\Reporting\Infrastructure\PeriodTotalsQuery;

final readonly class ReportService
{
    public function __construct(private PeriodTotalsQuery $totals, private CashflowQuery $cashflow)
    {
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
}
