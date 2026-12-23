<?php

declare(strict_types=1);

namespace App\Goals\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** A moeda é sempre a moeda base do utilizador. */
final readonly class CreateSavingsGoalInput
{
    public function __construct(
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 100)] public string $name,
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $targetAmount,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $targetDate = null,
    ) {
    }
}
