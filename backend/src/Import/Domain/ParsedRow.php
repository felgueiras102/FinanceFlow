<?php

declare(strict_types=1);

namespace App\Import\Domain;

/** One CSV line read with the mapping. The amount is signed: negative means money out. */
final readonly class ParsedRow
{
    private function __construct(
        public ?\DateTimeImmutable $date,
        public ?string $amount,
        public string $description,
        public ?RowError $error,
        public ?string $errorMessage,
    ) {
    }

    /** @param numeric-string $amount */
    public static function valid(\DateTimeImmutable $date, string $amount, string $description): self
    {
        return new self($date, $amount, $description, null, null);
    }

    public static function invalid(RowError $error, string $description, string $raw = ''): self
    {
        return new self(null, null, $description, $error, $error->message($raw));
    }

    public function isValid(): bool
    {
        return null === $this->error;
    }
}
