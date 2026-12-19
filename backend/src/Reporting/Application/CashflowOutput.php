<?php

declare(strict_types=1);

namespace App\Reporting\Application;

/** GET /reports/cashflow. */
final readonly class CashflowOutput
{
    /** @param list<CashflowItemOutput> $items um por mês/semana do período, sem buracos (zeros quando não há movimentos) */
    public function __construct(
        public string $granularity,
        public string $currency,
        public PeriodOutput $period,
        public array $items,
    ) {
    }
}
