<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateTransferInput
{
    public function __construct(
        #[Assert\NotBlank, Assert\Uuid] public string $fromAccountId,
        #[Assert\NotBlank, Assert\Uuid, Assert\NotEqualTo(propertyPath: 'fromAccountId', message: 'Choose a different destination account.')]
        public string $toAccountId,
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $amount,
        #[Assert\NotBlank, Assert\Date] public string $date,
        #[Assert\Length(max: 255)] public string $description = '',
    ) {
    }
}
