<?php

declare(strict_types=1);

namespace App\Identity\Application;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class UpdateMeInput
{
    public function __construct(
        #[Assert\Timezone] public ?string $timezone = null,
        #[Assert\Locale] public ?string $locale = null,
        #[Assert\Currency] public ?string $baseCurrency = null,
    ) {
    }
}
