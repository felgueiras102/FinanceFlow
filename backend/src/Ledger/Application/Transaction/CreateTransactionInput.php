<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateTransactionInput
{
    public function __construct(
        #[Assert\Choice(choices: ['INCOME', 'EXPENSE'])] public string $type,
        #[Assert\NotBlank, Assert\Uuid] public string $accountId,
        #[Assert\NotBlank, Assert\Uuid] public string $categoryId,
        #[Assert\NotBlank, Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public string $amount,
        #[Assert\NotBlank, Assert\Date] public string $date,
        #[Assert\Length(max: 255)] public string $description = '',
    ) {
    }
}
