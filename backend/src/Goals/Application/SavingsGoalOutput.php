<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Goals\Domain\SavingsGoal;
use App\Shared\Domain\Money\MoneyFactory;

/** Resumo de um objetivo: na listagem e no dashboard. O detalhe (SavingsGoalDetailOutput) junta as contribuições. */
final readonly class SavingsGoalOutput
{
    public function __construct(
        public string $id,
        public string $name,
        public string $targetAmount,
        public string $currency,
        public ?string $targetDate,
        public string $status,
        public string $contributed,
        // nunca negativo
        public string $remaining,
        // floor(contributed / target * 100); pode passar de 100 se o alvo baixar
        public int $progressPercent,
    ) {
    }

    public static function from(SavingsGoal $g): self
    {
        return new self(
            id: $g->getId()->toRfc4122(),
            name: $g->getName(),
            targetAmount: MoneyFactory::toApi($g->getTarget()),
            currency: $g->getCurrency(),
            targetDate: $g->getTargetDate()?->format('Y-m-d'),
            status: $g->getStatus()->value,
            contributed: MoneyFactory::toApi($g->totalContributed()),
            remaining: MoneyFactory::toApi($g->remaining()),
            progressPercent: $g->progressPercent(),
        );
    }
}
