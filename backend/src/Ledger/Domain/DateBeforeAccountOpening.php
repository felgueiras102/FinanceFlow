<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

/** A movement dated before the opening date of its account: the opening balance already counts it. */
final class DateBeforeAccountOpening extends \DomainException
{
    public const string PROBLEM_CODE = 'DATE_BEFORE_ACCOUNT_OPENING';

    public static function of(Account $account): self
    {
        return new self(\sprintf('The date is before the opening date of the account "%s" (%s).',
            $account->getName(), $account->getOpeningDate()->format('Y-m-d')));
    }
}
