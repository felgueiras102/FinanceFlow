<?php

declare(strict_types=1);

namespace App\Reporting\Application;

final readonly class RecentTransactionOutput
{
    public function __construct(
        public string $id,
        public string $date,
        public string $description,
        // INCOME, EXPENSE, TRANSFER_IN ou TRANSFER_OUT
        public string $type,
        // sempre positivo: a direção vem do tipo
        public string $amount,
        public string $currency,
        // CONFIRMED ou REVERSED
        public string $status,
        public string $accountId,
        public string $accountName,
        // null nas pernas de transferência
        public ?string $categoryId,
        public ?string $categoryName,
    ) {
    }
}
