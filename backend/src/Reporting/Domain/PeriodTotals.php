<?php

declare(strict_types=1);

namespace App\Reporting\Domain;

use Brick\Money\Money;

/** Receitas e despesas de um período (só INCOME/EXPENSE confirmadas e não compensatórias). */
final readonly class PeriodTotals
{
    public function __construct(public Money $income, public Money $expense)
    {
    }

    /** O KPI "poupança": pode ser negativo. */
    public function net(): Money
    {
        return $this->income->minus($this->expense);
    }
}
