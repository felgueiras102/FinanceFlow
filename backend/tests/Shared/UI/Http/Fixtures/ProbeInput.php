<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http\Fixtures;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class ProbeInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Length(max: 100)]
        public string $name = '',
        #[Assert\NotBlank, Assert\Email]
        public string $email = '',
    ) {
    }
}
