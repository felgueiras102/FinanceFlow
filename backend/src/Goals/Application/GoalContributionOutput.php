<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Goals\Domain\GoalContribution;
use App\Shared\Domain\Money\MoneyFactory;

final readonly class GoalContributionOutput
{
    public function __construct(
        public string $id,
        public string $accountId,
        public string $accountName,
        public string $amount,
        public string $date,
        public ?string $note,
    ) {
    }

    public static function from(GoalContribution $c): self
    {
        return new self(
            id: $c->getId()->toRfc4122(),
            accountId: $c->getAccount()->getId()->toRfc4122(),
            accountName: $c->getAccount()->getName(),
            amount: MoneyFactory::toApi($c->getAmount()),
            date: $c->getContributedAt()->format('Y-m-d'),
            note: $c->getNote(),
        );
    }
}
