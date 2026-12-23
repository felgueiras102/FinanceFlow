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
        #[Assert\NotBlank, Assert\Regex('/^-?\d{1,15}(\.\d{1,4})?$/D', message: 'Use a decimal such as "1000.00".')] public string $openingBalance = '0.00',
        #[Assert\NotBlank, Assert\Date] public string $openingDate = '',
        #[Assert\Currency] public ?string $currency = null,
        #[Assert\Regex('/^\d{1,15}(\.\d{1,2})?$/D', message: 'Use a decimal such as "1500.00".'),
            Assert\Positive(message: 'The credit limit must be greater than zero.'),]
        public ?string $creditLimit = null,
        /** O banco ou o emissor ("CGD", "Visa"). Opcional. */
        #[Assert\Length(max: 60)] public ?string $institution = null,
        /** Só nas contas à ordem e de poupança. Os espaços são ignorados. */
        #[Assert\Iban(message: 'This IBAN is not valid.')] public ?string $iban = null,
        /** Só nos cartões: os 4 últimos dígitos, nunca o número completo. */
        #[Assert\Regex('/^(\d{4})?$/D', message: 'Use the last 4 digits of the card.')] public ?string $cardLastDigits = null,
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
