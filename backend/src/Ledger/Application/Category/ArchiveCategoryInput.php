<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class ArchiveCategoryInput
{
    public function __construct(
        // O Assert\Uuid ignora a string vazia.
        #[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $reassignToCategoryId = null,
    ) {
    }
}
