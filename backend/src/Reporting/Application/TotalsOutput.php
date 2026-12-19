<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\PeriodTotals;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class TotalsOutput
{
    public function __construct(
        public string $income,
        public string $expense,
        // income - expense; pode ser negativo
        public string $net,
    ) {
    }

    public static function from(PeriodTotals $t): self
    {
        return new self(MoneyFactory::toApi($t->income), MoneyFactory::toApi($t->expense), MoneyFactory::toApi($t->net()));
    }
}
