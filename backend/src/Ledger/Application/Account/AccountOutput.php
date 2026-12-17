<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use App\Ledger\Domain\Account;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Money\Money;

final readonly class AccountOutput
{
    public function __construct(
        public string $id, public string $name, public string $type, public string $openingBalance,
        public string $openingDate, public string $currency, public bool $archived, public string $balance,
    ) {
    }

    /** @param Money $balance o saldo calculado pelo AccountBalances */
    public static function from(Account $a, Money $balance): self
    {
        return new self((string) $a->getId(), $a->getName(), $a->getType()->value,
            MoneyFactory::toApi($a->getOpeningBalance()), $a->getOpeningDate()->format('Y-m-d'),
            $a->getCurrency(), $a->isArchived(), MoneyFactory::toApi($balance));
    }
}
