<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ParsedRow;
use App\Import\Domain\RowError;
use Brick\Math\BigDecimal;

/** Reads one CSV record with the mapping. Pure: no I/O. */
final class ImportRowParser
{
    /**
     * @param list<string>        $cells
     * @param int                 $fractionDigits decimals allowed by the account currency
     * @param ?\DateTimeImmutable $openingDate    of the account: earlier rows cannot be imported
     */
    public function parse(array $cells, MappingInput $m, int $fractionDigits = 2, ?\DateTimeImmutable $openingDate = null): ParsedRow
    {
        $cell = static fn (?int $i): ?string => null === $i || !isset($cells[$i]) ? null : trim($cells[$i]);
        $description = preg_replace('/\s+/u', ' ', $cell($m->descriptionColumn) ?? '') ?? '';
        foreach ($m->columns() as $column) {
            if (null !== $column && !isset($cells[$column])) {
                return ParsedRow::invalid(RowError::MISSING_COLUMN, $description, (string) \count($cells));
            }
        }

        $rawDate = $cell($m->dateColumn) ?? '';
        $date = self::date($rawDate, $m->dateFormat);
        if (null === $date) {
            return ParsedRow::invalid(RowError::INVALID_DATE, $description, $rawDate);
        }
        if (null !== $openingDate && $date->format('Y-m-d') < $openingDate->format('Y-m-d')) {
            return ParsedRow::invalid(RowError::BEFORE_OPENING_DATE, $description, $rawDate);
        }

        $decimalSeparator = ',' === $m->decimalSeparator ? ',' : '.';
        if (null !== $m->amountColumn) {
            $rawAmount = $cell($m->amountColumn) ?? '';
            $amount = PtNumberParser::parse($rawAmount, $decimalSeparator);
        } else {
            $rawDebit = $cell($m->debitColumn) ?? '';
            $rawCredit = $cell($m->creditColumn) ?? '';
            $rawAmount = trim($rawDebit.' '.$rawCredit);
            $debit = PtNumberParser::parse($rawDebit, $decimalSeparator);
            $credit = PtNumberParser::parse($rawCredit, $decimalSeparator);
            // an empty cell is 0, but text that is not a number makes the row invalid
            $amount = (null === $debit && '' !== $rawDebit) || (null === $credit && '' !== $rawCredit) || (null === $debit && null === $credit)
                ? null
                // the debit is money out, with or without a minus sign in the file
                : (string) BigDecimal::of($credit ?? '0')->minus(BigDecimal::of($debit ?? '0')->abs())->toScale(2);
        }
        // credit - debit can have more digits than each cell: NUMERIC(19,4) holds 15 integer digits
        if (null === $amount || BigDecimal::of($amount)->strippedOfTrailingZeros()->getScale() > $fractionDigits
            || BigDecimal::of($amount)->abs()->isGreaterThanOrEqualTo(BigDecimal::of('1000000000000000'))) {
            return ParsedRow::invalid(RowError::INVALID_AMOUNT, $description, $rawAmount);
        }
        if (BigDecimal::of($amount)->isZero()) {
            return ParsedRow::invalid(RowError::ZERO_AMOUNT, $description, $rawAmount);
        }
        if ('' === $description) {
            return ParsedRow::invalid(RowError::MISSING_DESCRIPTION, $description);
        }

        /** @var numeric-string $signed */
        $signed = $amount;

        return ParsedRow::valid($date, $signed, mb_substr($description, 0, 255));
    }

    private static function date(string $raw, string $format): ?\DateTimeImmutable
    {
        $date = \DateTimeImmutable::createFromFormat('!'.$format, $raw);
        $errors = \DateTimeImmutable::getLastErrors();
        // createFromFormat() turns "32/12/2026" into 2027-01-01 and only leaves a warning
        if (false === $date || (false !== $errors && $errors['warning_count'] + $errors['error_count'] > 0)) {
            return null;
        }
        $year = (int) $date->format('Y');

        // "01/12/26" with a 4-digit year format gives the year 26
        return $year >= 1900 && $year <= 2999 ? $date : null;
    }
}
