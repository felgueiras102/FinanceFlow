<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class RegisterInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Email, Assert\Length(max: 180)] public string $email,
        #[Assert\NotBlank, Assert\Length(min: 12, max: 4096)] public string $password,
        #[Assert\NotBlank, Assert\Timezone] public string $timezone = 'Europe/Lisbon',
        /** Opcional: só para cumprimentar. */
        #[Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\NotBlank, Assert\Locale] public string $locale = 'pt-PT',
        #[Assert\NotBlank, Assert\Currency] public string $baseCurrency = 'EUR',
    ) {
    }
}
