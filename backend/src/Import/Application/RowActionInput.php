<?php

declare(strict_types=1);

namespace App\Import\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Body of PATCH /imports/{id}/rows/{rowId}. */
final readonly class RowActionInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Choice(choices: ['force', 'skip', 'unforce'])] public string $action = '',
    ) {
    }
}
