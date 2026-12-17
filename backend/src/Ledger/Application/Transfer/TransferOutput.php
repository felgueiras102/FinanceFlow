<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\Transfer;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class TransferOutput
{
    /** @param list<array{id: string, accountId: string, type: string, status: string}> $legs */
    public function __construct(
        public string $id,
        public string $fromAccountId,
        public string $toAccountId,
        public string $amount,
        public string $currency,
        public string $date,
        public string $description,
        public string $status,
        public ?string $reversalOfId,
        public array $legs,
    ) {
    }

    public static function from(Transfer $t): self
    {
        $amount = $t->getAmount();

        return new self(
            id: (string) $t->getId(),
            fromAccountId: (string) $t->getFromAccount()->getId(),
            toAccountId: (string) $t->getToAccount()->getId(),
            amount: MoneyFactory::toApi($amount),
            currency: $amount->getCurrency()->getCurrencyCode(),
            date: $t->getTransferDate()->format('Y-m-d'),
            description: $t->getDescription(),
            status: $t->getStatus()->value,
            reversalOfId: $t->getReversalOf()?->getId()->toRfc4122(),
            legs: array_map(static fn (Transaction $leg): array => [
                'id' => (string) $leg->getId(),
                'accountId' => (string) $leg->getAccount()->getId(),
                'type' => $leg->getType()->value,
                'status' => $leg->getStatus()->value,
            ], $t->getLegs()),
        );
    }
}
