<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateBudgetInput
{
    public const string MONTH_PATTERN = '/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/D';

    public function __construct(
        #[Assert\NotBlank, Assert\Uuid] public string $categoryId,
        #[Assert\NotBlank, Assert\Regex(self::MONTH_PATTERN, message: 'Use the YYYY-MM format.')] public string $month,
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $limit,
    ) {
    }
}
