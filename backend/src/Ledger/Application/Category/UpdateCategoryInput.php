<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class UpdateCategoryInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true, normalizer: 'trim'), Assert\Length(max: 100)] public ?string $name = null,
        // O Assert\Uuid ignora a string vazia.
        #[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $parentId = null,
    ) {
    }
}
