<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

final readonly class CreateAccountInput
{
    public function __construct(
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 100)] public string $name,
        #[Assert\Choice(choices: ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'])] public string $type,
        #[Assert\Regex('/^-?\d{1,15}(\.\d{1,4})?$/D', message: 'Use a decimal such as "1000.00".')] public string $openingBalance = '0.00',
        #[Assert\NotBlank, Assert\Date] public string $openingDate = '',
        #[Assert\Currency] public ?string $currency = null,
        #[Assert\Regex('/^\d{1,15}(\.\d{1,2})?$/D', message: 'Use a decimal such as "1500.00".'),
            Assert\Positive(message: 'The credit limit must be greater than zero.'),]
        public ?string $creditLimit = null,
    ) {
    }

    #[Assert\Callback]
    public function validateCreditLimit(ExecutionContextInterface $context): void
    {
        if (null !== $this->creditLimit && 'CREDIT_CARD' !== $this->type) {
            $context->buildViolation('Only credit cards have a credit limit.')->atPath('creditLimit')->addViolation();
        }
    }
}
