<?php

declare(strict_types=1);

namespace App\Export\Application;

/**
 * Prevents CSV formula injection: Excel and LibreOffice run a cell that starts with "=", "+", "-",
 * "@", a tab or a carriage return as a formula, also after leading spaces. The "'" prefix makes
 * them show it as text.
 */
final class CsvSafe
{
    public static function cell(string $value): string
    {
        return 1 === preg_match('/^\s*[=+\-@\t\r\n]/u', $value) ? "'".$value : $value;
    }
}
