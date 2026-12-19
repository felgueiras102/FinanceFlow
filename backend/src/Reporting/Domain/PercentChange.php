<?php

declare(strict_types=1);

namespace App\Reporting\Domain;

use Brick\Math\RoundingMode;
use Brick\Money\Money;

final class PercentChange
{
    /**
     * (atual − anterior) × 100 / anterior, com 1 casa ("20.0"); null quando o anterior é zero.
     *
     * Calculada sobre os valores com sinal: um net de −100 para +50 dá "-150.0".
     */
    public static function between(Money $previous, Money $current): ?string
    {
        $prev = $previous->getAmount();
        if ($prev->isZero()) {
            return null;
        }

        return (string) $current->getAmount()->minus($prev)->multipliedBy(100)
            ->dividedBy($prev, 1, RoundingMode::HalfUp);
    }
}
