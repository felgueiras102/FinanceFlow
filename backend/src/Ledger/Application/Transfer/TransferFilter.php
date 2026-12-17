<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use Symfony\Component\Validator\Constraints as Assert;

/** Parâmetros de GET /transfers. */
final readonly class TransferFilter
{
    public function __construct(
        // o máximo evita que o offset ultrapasse o limite de um inteiro
        #[Assert\Range(min: 1, max: 1_000_000)] public int $page = 1,
        #[Assert\Range(min: 1, max: 100)] public int $limit = 25,
    ) {
    }
}
