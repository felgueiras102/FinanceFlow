<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

final readonly class UpdateAccountInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true, normalizer: 'trim'), Assert\Length(max: 100)] public ?string $name = null,
        #[Assert\Choice(choices: ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'])] public ?string $type = null,
        /** null não mexe no limite; "" apaga-o. */
        #[Assert\Regex('/^$|^\d{1,15}(\.\d{1,2})?$/D', message: 'Use a decimal such as "1500.00", or "" to remove the limit.')]
        public ?string $creditLimit = null,
        // null não mexe; "" apaga
        /** O banco ou o emissor ("CGD", "Visa"). Opcional. */
        #[Assert\Length(max: 60)] public ?string $institution = null,
        /** Só nas contas à ordem e de poupança. Os espaços são ignorados. */
        #[Assert\Iban(message: 'This IBAN is not valid.')] public ?string $iban = null,
        /** Só nos cartões: os 4 últimos dígitos, nunca o número completo. */
        #[Assert\Regex('/^(\d{4})?$/D', message: 'Use the last 4 digits of the card.')] public ?string $cardLastDigits = null,
        // Só existem para serem rejeitados: sem estas propriedades, os campos seriam ignorados em silêncio.
        #[Assert\IsNull(message: 'This field cannot be changed.')] public mixed $openingBalance = null,
        #[Assert\IsNull(message: 'This field cannot be changed.')] public mixed $openingDate = null,
        #[Assert\IsNull(message: 'This field cannot be changed.')] public mixed $currency = null,
    ) {
    }

    /** Se o pedido também muda o tipo, é o novo tipo que conta; senão é a entidade que decide. */
    #[Assert\Callback]
    public function validateCreditLimit(ExecutionContextInterface $context): void
    {
        $setsALimit = null !== $this->creditLimit && '' !== $this->creditLimit;
        if ($setsALimit && null !== $this->type && 'CREDIT_CARD' !== $this->type) {
            $context->buildViolation('Only credit cards have a credit limit.')->atPath('creditLimit')->addViolation();
        }
        if ($setsALimit && 0 === preg_match('/[1-9]/', $this->creditLimit)) {
            $context->buildViolation('The credit limit must be greater than zero.')->atPath('creditLimit')->addViolation();
        }
    }
}
