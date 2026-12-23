<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Application\Validation\NotLeakedPassword;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class ResetConfirmInput
{
    public function __construct(
        #[Assert\NotBlank] public string $token,
        // por esta ordem: o serviço externo só é chamado se o resto estiver certo
        #[Assert\Sequentially([new Assert\NotBlank(), new Assert\Length(min: 12, max: 4096), new NotLeakedPassword()])] public string $password,   // mesmas regras do registo
    ) {
    }
}
