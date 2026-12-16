<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateAccountInput
{
    public function __construct(
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 100)] public string $name,
        #[Assert\Choice(choices: ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'])] public string $type,
        #[Assert\Regex('/^-?\d{1,15}(\.\d{1,4})?$/D', message: 'Use a decimal such as "1000.00".')] public string $openingBalance = '0.00',
        #[Assert\NotBlank, Assert\Date] public string $openingDate = '',
        #[Assert\Currency] public ?string $currency = null,
    ) {
    }
}
