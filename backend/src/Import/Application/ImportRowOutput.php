<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Import\Domain\ImportRow;
use Brick\Math\BigDecimal;

final readonly class ImportRowOutput
{
    /** @param list<string> $raw */
    public function __construct(
        public string $id,
        public int $rowNumber,
        public ?string $date,
        // signed, with 2 decimals: negative is money out
        public ?string $amount,
        public string $description,
        public string $status,
        public ?string $errorCode,
        public ?string $errorMessage,
        // a duplicate that the user chose to import
        public bool $forced,
        public array $raw,
        public ?string $categoryId,
        // the category is a suggestion from the user's history, not a choice
        public bool $categorySuggested,
    ) {
    }

    public static function from(ImportRow $row): self
    {
        $amount = $row->getAmount();
        $category = $row->getCategory();
        $category = null !== $category && !$category->isArchived() ? $category : null;

        return new self(
            id: $row->getId()->toRfc4122(),
            rowNumber: $row->getRowNumber(),
            date: $row->getTransactionDate()?->format('Y-m-d'),
            amount: null === $amount ? null : (string) BigDecimal::of($amount)->toScale(2),
            description: $row->getDescription(),
            status: $row->getStatus()->value,
            errorCode: $row->getErrorCode()?->value,
            errorMessage: $row->getErrorMessage(),
            forced: $row->isForced(),
            raw: $row->getRawData(),
            // an archived category is not used by the confirmation, so the row shows as uncategorized
            categoryId: $category?->getId()->toRfc4122(),
            categorySuggested: null !== $category && $row->isCategorySuggested(),
        );
    }
}
