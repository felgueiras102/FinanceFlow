<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Goals\Domain\GoalContribution;
use App\Goals\Domain\SavingsGoal;

/** Os campos do SavingsGoalOutput mais a lista de contribuições. */
final readonly class SavingsGoalDetailOutput
{
    /** @param list<GoalContributionOutput> $contributions pela data da contribuição */
    public function __construct(
        public string $id,
        public string $name,
        public string $targetAmount,
        public string $currency,
        public ?string $targetDate,
        public string $status,
        public string $contributed,
        public string $remaining,
        public int $progressPercent,
        public array $contributions,
    ) {
    }

    public static function from(SavingsGoal $g): self
    {
        $s = SavingsGoalOutput::from($g);

        return new self($s->id, $s->name, $s->targetAmount, $s->currency, $s->targetDate, $s->status,
            $s->contributed, $s->remaining, $s->progressPercent,
            array_map(static fn (GoalContribution $c): GoalContributionOutput => GoalContributionOutput::from($c), $g->getContributions()),
        );
    }
}
