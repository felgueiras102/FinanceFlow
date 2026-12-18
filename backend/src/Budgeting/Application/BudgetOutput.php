<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use App\Budgeting\Domain\Budget;
use App\Budgeting\Domain\BudgetProgress;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class BudgetOutput
{
    public function __construct(
        public string $id,
        public string $categoryId,
        public string $categoryName,
        public string $month,
        public string $limit,
        public string $spent,
        // limit - spent; negativo quando o orçamento foi excedido
        public string $remaining,
        // floor(spent / limit * 100); pode passar de 100
        public int $percent,
        public string $currency,
    ) {
    }

    public static function from(Budget $b, BudgetProgress $progress): self
    {
        return new self(
            id: $b->getId()->toRfc4122(),
            categoryId: $b->getCategory()->getId()->toRfc4122(),
            categoryName: $b->getCategory()->getName(),
            month: $b->getPeriodStart()->format('Y-m'),
            limit: MoneyFactory::toApi($progress->limit),
            spent: MoneyFactory::toApi($progress->spent),
            remaining: MoneyFactory::toApi($progress->remaining),
            percent: $progress->percent,
            currency: $b->getCurrency(),
        );
    }
}
