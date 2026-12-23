<?php

declare(strict_types=1);

namespace App\Import\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Body of PUT /imports/{id}/rows/{rowId}/category. Null leaves the row without a category. */
final readonly class RowCategoryInput
{
    public function __construct(#[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $categoryId = null)
    {
    }
}
