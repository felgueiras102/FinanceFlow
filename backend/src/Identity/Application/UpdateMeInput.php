<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class UpdateMeInput
{
    public function __construct(
        // as constraints de formato aceitam "": sem o NotBlank, um fuso vazio era gravado
        #[Assert\NotBlank(allowNull: true), Assert\Timezone] public ?string $timezone = null,
        /** null não mexe no nome; "" apaga-o. */
        #[Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\NotBlank(allowNull: true), Assert\Locale, Assert\Length(max: 10)] public ?string $locale = null,
        #[Assert\NotBlank(allowNull: true), Assert\Currency] public ?string $baseCurrency = null,
    ) {
    }
}
