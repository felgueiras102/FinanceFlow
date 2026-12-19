<?php

declare(strict_types=1);

namespace App\Reporting\Domain;

use Brick\Math\RoundingMode;
use Brick\Money\Money;

final class PercentShare
{
    /** parte × 100 / total, com 1 casa ("66.7"); "0.0" quando o total é zero. */
    public static function of(Money $part, Money $total): string
    {
        $whole = $total->getAmount();
        if ($whole->isZero()) {
            return '0.0';
        }

        return (string) $part->getAmount()->multipliedBy(100)->dividedBy($whole, 1, RoundingMode::HalfUp);
    }
}
