<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class ResetConfirmInput
{
    public function __construct(
        #[Assert\NotBlank] public string $token,
        #[Assert\NotBlank, Assert\Length(min: 12, max: 4096)] public string $password,   // mesmas regras do registo
    ) {
    }
}
