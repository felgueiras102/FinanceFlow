<?php

declare(strict_types=1);

namespace App\Goals\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Um campo ausente não é alterado; "targetDate": null tira a data. Para cancelar usa-se o DELETE. */
final readonly class UpdateSavingsGoalInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true, normalizer: 'trim'), Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\NotBlank(allowNull: true), Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public ?string $targetAmount = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $targetDate = null,
        // Só existem para serem rejeitados: sem estas propriedades, os campos seriam ignorados em silêncio.
        #[Assert\IsNull(message: 'The currency cannot be changed.')] public mixed $currency = null,
        #[Assert\IsNull(message: 'The status cannot be changed directly. Use DELETE to cancel the goal.')] public mixed $status = null,
    ) {
    }
}
