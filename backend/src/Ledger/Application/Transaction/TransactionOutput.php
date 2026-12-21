<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use App\Ledger\Domain\Transaction;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class TransactionOutput
{
    public function __construct(
        public string $id,
        public string $type,
        public string $accountId,
        public ?string $categoryId,
        public string $amount,
        public string $currency,
        public string $date,
        public string $description,
        public string $status,
        public ?string $reversalOfId,
        // as pernas editam-se e estornam-se através da transferência
        public ?string $transferId,
        // RECURRING: gerada por uma regra de recorrência; IMPORTED: criada por uma importação CSV; MANUAL: as restantes
        public string $origin,
        // nas pernas de transferências: a outra conta (a de destino na saída, a de origem na entrada)
        public ?string $counterpartAccountId = null,
    ) {
    }

    public static function from(Transaction $t): self
    {
        $amount = $t->getAmount();

        return new self(
            id: (string) $t->getId(),
            type: $t->getType()->value,
            accountId: (string) $t->getAccount()->getId(),
            categoryId: $t->getCategory()?->getId()->toRfc4122(),
            amount: MoneyFactory::toApi($amount),
            currency: $amount->getCurrency()->getCurrencyCode(),
            date: $t->getTransactionDate()->format('Y-m-d'),
            description: $t->getDescription(),
            status: $t->getStatus()->value,
            reversalOfId: $t->getReversalOf()?->getId()->toRfc4122(),
            transferId: $t->getTransfer()?->getId()->toRfc4122(),
            origin: match (true) {
                null !== $t->getRecurrenceRule() => 'RECURRING',
                null !== $t->getImportFingerprint() => 'IMPORTED',
                default => 'MANUAL',
            },
            counterpartAccountId: self::counterpart($t),
        );
    }

    /** A outra conta de uma perna de transferência; null nas restantes transações. */
    private static function counterpart(Transaction $t): ?string
    {
        $transfer = $t->getTransfer();
        if (null === $transfer) {
            return null;
        }
        $from = $transfer->getFromAccount();
        $other = $from->getId()->equals($t->getAccount()->getId()) ? $transfer->getToAccount() : $from;

        return $other->getId()->toRfc4122();
    }
}
