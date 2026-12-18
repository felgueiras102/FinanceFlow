<?php

declare(strict_types=1);

namespace App\Budgeting\Domain;

use Brick\Math\RoundingMode;
use Brick\Money\Money;

/** O estado de um orçamento: quanto se gastou, quanto falta (pode ser negativo) e a percentagem (pode passar de 100). */
final readonly class BudgetProgress
{
    private function __construct(
        public Money $limit,
        public Money $spent,
        public Money $remaining,
        public int $percent,
    ) {
    }

    public static function of(Money $limit, Money $spent): self
    {
        if (!$limit->isPositive()) {
            throw new \DomainException('Limit must be positive.');
        }
        $percent = $spent->getAmount()->multipliedBy(100)
            ->dividedBy($limit->getAmount(), 0, RoundingMode::Down)
            ->toInt();

        return new self($limit, $spent, $limit->minus($spent), $percent);
    }
}
