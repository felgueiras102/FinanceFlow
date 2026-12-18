<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Só o limite muda: outra categoria ou outro mês é, na prática, outro orçamento (remove e cria). */
final readonly class UpdateBudgetInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $limit,
        // Só existem para serem rejeitados: sem estas propriedades, os campos seriam ignorados em silêncio.
        #[Assert\IsNull(message: 'The category cannot be changed. Delete this budget and create a new one.')] public ?string $categoryId = null,
        #[Assert\IsNull(message: 'The month cannot be changed. Delete this budget and create a new one.')] public ?string $month = null,
    ) {
    }
}
