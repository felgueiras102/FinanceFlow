<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use Symfony\Component\Validator\Constraints as Assert;

/** Um campo ausente ou null não é alterado. */
final readonly class UpdateTransferInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true), Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public ?string $amount = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $date = null,
        #[Assert\Length(max: 255)] public ?string $description = null,
        // Só existem para serem rejeitados: sem elas, os campos seriam ignorados em silêncio.
        #[Assert\IsNull(message: 'The accounts cannot be changed. Reverse this transfer and create a new one.')] public ?string $fromAccountId = null,
        #[Assert\IsNull(message: 'The accounts cannot be changed. Reverse this transfer and create a new one.')] public ?string $toAccountId = null,
    ) {
    }
}
