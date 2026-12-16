<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use Symfony\Component\Validator\Constraints as Assert;

/** Um campo ausente ou null não é alterado. */
final readonly class UpdateTransactionInput
{
    public function __construct(
        #[Assert\Length(max: 255)] public ?string $description = null,
        #[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $categoryId = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $date = null,
        #[Assert\NotBlank(allowNull: true), Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public ?string $amount = null,
        // Só existe para ser rejeitado: sem esta propriedade, o campo seria ignorado em silêncio.
        #[Assert\IsNull(message: 'The account cannot be changed. Reverse this transaction and create a new one.')] public ?string $accountId = null,
    ) {
    }
}
