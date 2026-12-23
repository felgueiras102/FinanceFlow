<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

final readonly class CreateRecurrenceRuleInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Uuid] public string $accountId,
        #[Assert\NotBlank, Assert\Uuid] public string $categoryId,
        #[Assert\Choice(choices: ['INCOME', 'EXPENSE'])] public string $type,
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $amount,
        #[Assert\Choice(choices: ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'])] public string $frequency,
        #[Assert\NotBlank, Assert\Date] public string $startDate,
        #[Assert\Length(max: 255)] public string $description = '',
        #[Assert\Range(min: 1, max: 365)] public int $intervalCount = 1,
        // vazio numa regra mensal ou anual: usa o dia de startDate
        #[Assert\Range(min: 1, max: 31)] public ?int $dayOfMonth = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $endDate = null,
    ) {
    }

    #[Assert\Callback]
    public function validateCalendar(ExecutionContextInterface $context): void
    {
        if (null !== $this->endDate && $this->endDate < $this->startDate) {   // 'Y-m-d' compara bem como string
            $context->buildViolation('endDate must be on or after startDate.')->atPath('endDate')->addViolation();
        }
        if (null !== $this->dayOfMonth && !\in_array($this->frequency, ['MONTHLY', 'YEARLY'], true)) {
            $context->buildViolation('dayOfMonth only applies to MONTHLY and YEARLY rules.')->atPath('dayOfMonth')->addViolation();
        }
    }
}
