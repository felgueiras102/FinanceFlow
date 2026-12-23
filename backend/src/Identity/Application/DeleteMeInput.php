<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class DeleteMeInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Length(max: 4096)] public string $password,
    ) {
    }
}
