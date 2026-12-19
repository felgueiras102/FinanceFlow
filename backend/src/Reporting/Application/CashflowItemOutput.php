<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\PeriodTotals;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class CashflowItemOutput
{
    public function __construct(
        // início do balde, 'Y-m-d': dia 1 do mês, ou a segunda-feira da semana (pode ser antes de from)
        public string $period,
        public string $income,
        public string $expense,
        public string $net,
    ) {
    }

    public static function from(\DateTimeImmutable $start, PeriodTotals $t): self
    {
        return new self($start->format('Y-m-d'), MoneyFactory::toApi($t->income), MoneyFactory::toApi($t->expense), MoneyFactory::toApi($t->net()));
    }
}
