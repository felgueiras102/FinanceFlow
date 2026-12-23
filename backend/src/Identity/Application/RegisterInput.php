<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Application\Validation\NotLeakedPassword;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class RegisterInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Email, Assert\Length(max: 180)] public string $email,
        // por esta ordem: o serviço externo só é chamado se o resto estiver certo
        #[Assert\Sequentially([new Assert\NotBlank(), new Assert\Length(min: 12, max: 4096), new NotLeakedPassword()])] public string $password,
        #[Assert\NotBlank, Assert\Timezone] public string $timezone = 'Europe/Lisbon',
        /** Opcional: só para cumprimentar. */
        #[Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\NotBlank, Assert\Locale, Assert\Length(max: 10)] public string $locale = 'pt-PT',
        #[Assert\NotBlank, Assert\Currency] public string $baseCurrency = 'EUR',
    ) {
    }
}
