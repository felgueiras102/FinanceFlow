<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\PercentChange;
use App\Reporting\Domain\PeriodTotals;
use App\Reporting\Domain\ReportPeriod;

/** GET /reports/summary. */
final readonly class SummaryOutput
{
    /**
     * @param array{income: ?string, expense: ?string, net: ?string} $change variação em % com 1 casa ("20.0"),
     *                                                                       null quando o valor anterior é zero
     */
    public function __construct(
        public PeriodOutput $period,
        public PeriodOutput $previousPeriod,
        public string $currency,
        public TotalsOutput $current,
        public TotalsOutput $previous,
        public array $change,
    ) {
    }

    public static function from(ReportPeriod $period, PeriodTotals $current, PeriodTotals $previous, string $currency): self
    {
        return new self(
            PeriodOutput::from($period),
            PeriodOutput::from($period->previous()),
            $currency,
            TotalsOutput::from($current),
            TotalsOutput::from($previous),
            [
                'income' => PercentChange::between($previous->income, $current->income),
                'expense' => PercentChange::between($previous->expense, $current->expense),
                'net' => PercentChange::between($previous->net(), $current->net()),
            ],
        );
    }
}
