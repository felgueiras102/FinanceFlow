<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use Symfony\Component\Validator\Constraints as Assert;

/** Parâmetros de GET /transactions. Um filtro vazio é o mesmo que não o enviar. */
final readonly class TransactionFilter
{
    public function __construct(
        // o máximo evita que o offset ultrapasse o limite de um inteiro
        #[Assert\Range(min: 1, max: 1_000_000)] public int $page = 1,
        #[Assert\Range(min: 1, max: 100)] public int $limit = 25,
        #[Assert\Choice(choices: ['date', 'amount'])] public string $sort = 'date',
        #[Assert\Choice(choices: ['asc', 'desc'])] public string $direction = 'desc',
        #[Assert\Uuid] public ?string $accountId = null,
        #[Assert\Uuid] public ?string $categoryId = null,
        #[Assert\Choice(choices: ['', 'INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'])] public ?string $type = null,
        #[Assert\Date] public ?string $from = null,
        #[Assert\Date] public ?string $to = null,
        #[Assert\Length(max: 100)] public ?string $q = null,
    ) {
    }
}
