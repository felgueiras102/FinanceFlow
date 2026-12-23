<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use Symfony\Component\Validator\Constraints as Assert;

/**
 * Um campo ausente não é alterado; "endDate": null tira o fim à regra.
 * Para mudar a conta, o tipo, a frequência ou as datas de início, pausa-se a regra e cria-se outra.
 */
final readonly class UpdateRecurrenceRuleInput
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true), Assert\Regex('/^\d{1,15}(\.\d{1,4})?$/D', message: 'Use a positive decimal such as "12.34".')] public ?string $amount = null,
        #[Assert\Length(max: 255)] public ?string $description = null,
        #[Assert\NotBlank(allowNull: true), Assert\Uuid] public ?string $categoryId = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $endDate = null,
        // Só existem para serem rejeitados: sem estas propriedades, os campos seriam ignorados em silêncio.
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $accountId = null,
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $type = null,
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $frequency = null,
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $intervalCount = null,
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $dayOfMonth = null,
        #[Assert\IsNull(message: 'This field cannot be changed. Pause this rule and create a new one.')] public mixed $startDate = null,
    ) {
    }
}
