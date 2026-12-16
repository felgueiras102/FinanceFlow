<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateCategoryInput
{
    public function __construct(
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 100)] public string $name,
        #[Assert\Choice(choices: ['INCOME', 'EXPENSE'])] public string $kind,
        // O Assert\Uuid ignora a string vazia.
        #[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $parentId = null,
    ) {
    }
}
