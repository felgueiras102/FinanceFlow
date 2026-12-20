<?php

declare(strict_types=1);

namespace App\Import\Application;

use Brick\Math\BigDecimal;

/**
 * Reads amounts as Portuguese bank statements write them ("1.234,56", "-12,30", "1 234,56", "12 €").
 *
 * The parser is strict: thousands groups must have 3 digits and an amount has at most 2 decimals,
 * so that a wrong decimal separator in the mapping makes the row invalid instead of importing a
 * different amount. "1.234" is ambiguous (one thousand in PT, one point two in EN), so the mapping
 * gives the decimal separator. Without it, the last "," or "." is the decimal separator.
 */
final class PtNumberParser
{
    /**
     * @param ','|'.'|null $decimalSeparator
     *
     * @return numeric-string|null signed, with 2 decimals ("-12.30"); null when the text is not an amount
     */
    public static function parse(string $raw, ?string $decimalSeparator = null): ?string
    {
        $s = trim(str_replace(['€', "\u{00A0}", "\u{202F}"], ['', ' ', ' '], $raw));
        if ('' === $s) {
            return null;
        }
        if (null === $decimalSeparator) {
            $comma = strrpos($s, ',');
            $dot = strrpos($s, '.');
            $decimalSeparator = false !== $comma && (false === $dot || $comma > $dot) ? ',' : '.';
        }
        $group = preg_quote(',' === $decimalSeparator ? '.' : ',', '/');
        $decimal = preg_quote($decimalSeparator, '/');
        // the groups use the other separator or a space, never both
        $pattern = '/^([+-])? ?(\d{1,3}(?:'.$group.'\d{3})+|\d{1,3}(?: \d{3})+|\d+)(?:'.$decimal.'(\d{1,2}))?$/D';
        if (1 !== preg_match($pattern, $s, $m)) {
            return null;
        }
        $digits = ltrim(str_replace([',', '.', ' '], '', $m[2]), '0');
        // at most 15 integer digits: the limit of NUMERIC(19,4)
        if (\strlen($digits) > 15) {
            return null;
        }

        /** @var numeric-string $amount */
        $amount = (string) BigDecimal::of(('-' === $m[1] ? '-' : '').('' === $digits ? '0' : $digits).'.'.($m[3] ?? '0'))->toScale(2);

        return $amount;
    }
}
