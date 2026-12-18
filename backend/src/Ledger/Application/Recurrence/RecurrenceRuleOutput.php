<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Shared\Domain\Money\MoneyFactory;

/** Inclui os nomes da conta e da categoria, para o frontend não ter de cruzar dados. */
final readonly class RecurrenceRuleOutput
{
    public function __construct(
        public string $id,
        public string $accountId,
        public string $accountName,
        public string $categoryId,
        public string $categoryName,
        public string $type,
        public string $amount,
        public string $currency,
        public string $description,
        public string $frequency,
        public int $intervalCount,
        public ?int $dayOfMonth,
        public string $startDate,
        public ?string $endDate,
        public ?string $nextOccurrenceDate,
        public string $status,
    ) {
    }

    public static function from(RecurrenceRule $r): self
    {
        $amount = $r->getAmount();

        return new self(
            id: $r->getId()->toRfc4122(),
            accountId: $r->getAccount()->getId()->toRfc4122(),
            accountName: $r->getAccount()->getName(),
            categoryId: $r->getCategory()->getId()->toRfc4122(),
            categoryName: $r->getCategory()->getName(),
            type: $r->getType()->value,
            amount: MoneyFactory::toApi($amount),
            currency: $amount->getCurrency()->getCurrencyCode(),
            description: $r->getDescription(),
            frequency: $r->getFrequency()->value,
            intervalCount: $r->getIntervalCount(),
            dayOfMonth: $r->getDayOfMonth(),
            startDate: $r->getStartDate()->format('Y-m-d'),
            endDate: $r->getEndDate()?->format('Y-m-d'),
            nextOccurrenceDate: $r->getNextOccurrenceDate()?->format('Y-m-d'),
            status: $r->getStatus()->value,
        );
    }
}
