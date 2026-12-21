<?php

declare(strict_types=1);

namespace App\Import\Domain;

/** Why a row is INVALID or DUPLICATE. The API returns the code, so that the frontend can translate it. */
enum RowError: string
{
    case INVALID_DATE = 'INVALID_DATE';
    case BEFORE_OPENING_DATE = 'BEFORE_OPENING_DATE';
    case INVALID_AMOUNT = 'INVALID_AMOUNT';
    case ZERO_AMOUNT = 'ZERO_AMOUNT';
    case MISSING_DESCRIPTION = 'MISSING_DESCRIPTION';
    case MISSING_COLUMN = 'MISSING_COLUMN';
    case ALREADY_IMPORTED = 'ALREADY_IMPORTED';
    case REPEATED_IN_FILE = 'REPEATED_IN_FILE';

    public function isDuplicate(): bool
    {
        return self::ALREADY_IMPORTED === $this || self::REPEATED_IN_FILE === $this;
    }

    public function message(string $raw = ''): string
    {
        return match ($this) {
            self::INVALID_DATE => \sprintf('Invalid date "%s".', mb_substr($raw, 0, 40)),
            self::BEFORE_OPENING_DATE => \sprintf('Date "%s" is before the opening date of the account.', mb_substr($raw, 0, 40)),
            self::INVALID_AMOUNT => \sprintf('Invalid amount "%s".', mb_substr($raw, 0, 40)),
            self::ZERO_AMOUNT => 'Amount cannot be zero.',
            self::MISSING_DESCRIPTION => 'Description is empty.',
            self::MISSING_COLUMN => \sprintf('The line has %s column(s), fewer than the mapping needs.', $raw),
            self::ALREADY_IMPORTED => 'Already imported into this account.',
            self::REPEATED_IN_FILE => 'Repeated in this file.',
        };
    }
}
