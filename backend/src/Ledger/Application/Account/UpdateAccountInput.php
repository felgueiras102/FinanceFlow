<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class UpdateAccountInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true, normalizer: 'trim'), Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\Choice(choices: ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'])] public ?string $type = null,
    ) {
    }
}
