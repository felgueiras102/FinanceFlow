<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class ResetRequestInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Email, Assert\Length(max: 180)] public string $email,
    ) {
    }
}
