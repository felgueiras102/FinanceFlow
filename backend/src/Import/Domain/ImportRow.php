<?php

declare(strict_types=1);

namespace App\Import\Domain;

use App\Import\Infrastructure\ImportRowRepository;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Transaction;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * One data line of an import. Only VALID rows become transactions on confirmation.
 *
 * The amount is signed: negative is money out (EXPENSE), positive is money in (INCOME).
 */
#[ORM\Entity(repositoryClass: ImportRowRepository::class)]
#[ORM\Table(name: 'import_row')]
#[ORM\UniqueConstraint(name: 'uniq_import_row_batch_number', columns: ['batch_id', 'row_number'])]
#[ORM\Index(name: 'idx_import_row_batch_status', columns: ['batch_id', 'status'])]
class ImportRow
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private ImportBatch $batch;
    // position of the record in the file, 1 is the first one (the header, when there is one)
    #[ORM\Column] private int $rowNumber;
    /** @var list<string> the original cells, in UTF-8 */
    #[ORM\Column(type: Types::JSON, options: ['jsonb' => true])] private array $rawData;
    #[ORM\Column(type: Types::DATE_IMMUTABLE, nullable: true)] private ?\DateTimeImmutable $transactionDate;
    #[ORM\Column(type: Types::DECIMAL, precision: 19, scale: 4, nullable: true)] private ?string $amount;
    #[ORM\Column(length: 255)] private string $description;
    #[ORM\Column(length: 20, enumType: ImportRowStatus::class)] private ImportRowStatus $status;
    #[ORM\Column(length: 30, nullable: true, enumType: RowError::class)] private ?RowError $errorCode;
    #[ORM\Column(length: 255, nullable: true)] private ?string $errorMessage;
    // a duplicate that the user chose to import
    #[ORM\Column(options: ['default' => false])] private bool $forced = false;
    // only on rows with a valid date and amount
    #[ORM\Column(length: 64, nullable: true)] private ?string $fingerprint;
    #[ORM\ManyToOne, ORM\JoinColumn(onDelete: 'SET NULL')] private ?Category $category = null;
    // true while the category is the suggestion of CategorySuggester, false after the user chooses
    #[ORM\Column(options: ['default' => false])] private bool $categorySuggested = false;
    #[ORM\ManyToOne, ORM\JoinColumn(onDelete: 'SET NULL')] private ?Transaction $transaction = null;
    /** @param list<string> $raw */
    private function __construct(ImportBatch $batch, int $rowNumber, array $raw, ParsedRow $parsed, ?string $fingerprint)
    {
        $this->id = Uuid::v7();
        $this->batch = $batch;
        $this->rowNumber = $rowNumber;
        $this->rawData = $raw;
        $this->transactionDate = $parsed->date;
        $this->amount = $parsed->amount;
        $this->description = mb_substr($parsed->description, 0, 255);
        $this->status = $parsed->isValid() ? ImportRowStatus::VALID : ImportRowStatus::INVALID;
        $this->errorCode = $parsed->error;
        $this->errorMessage = $parsed->errorMessage;
        $this->fingerprint = $fingerprint;
    }

    /** @param list<string> $raw */
    public static function parsed(ImportBatch $batch, Uuid $accountId, int $rowNumber, array $raw, ParsedRow $parsed): self
    {
        $fingerprint = null !== $parsed->date && null !== $parsed->amount
            ? Fingerprint::of($accountId, $parsed->date, $parsed->amount, $parsed->description)
            : null;

        return new self($batch, $rowNumber, $raw, $parsed, $fingerprint);
    }

    /** Imports a DUPLICATE row, or brings back a SKIPPED one. */
    public function force(): void
    {
        $wasDuplicate = true === $this->errorCode?->isDuplicate();
        if (ImportRowStatus::DUPLICATE !== $this->status && !(ImportRowStatus::SKIPPED === $this->status && null !== $this->fingerprint)) {
            throw new \DomainException('Only duplicate or skipped rows can be imported.');
        }
        $this->status = ImportRowStatus::VALID;
        $this->forced = $wasDuplicate;
    }

    /** Undoes force() on a duplicate. */
    public function unforce(): void
    {
        if (ImportRowStatus::VALID !== $this->status || !$this->forced) {
            throw new \DomainException('Only forced duplicate rows can be undone.');
        }
        $this->status = ImportRowStatus::DUPLICATE;
        $this->forced = false;
    }

    public function skip(): void
    {
        if (!\in_array($this->status, [ImportRowStatus::VALID, ImportRowStatus::DUPLICATE], true)) {
            throw new \DomainException('Only valid or duplicate rows can be skipped.');
        }
        $this->status = ImportRowStatus::SKIPPED;
        $this->forced = false;
    }

    /** The user's choice: it is no longer a suggestion. Null leaves the row without a category. */
    public function chooseCategory(?Category $category): void
    {
        if (null === $this->amount || !\in_array($this->status, [ImportRowStatus::VALID, ImportRowStatus::DUPLICATE, ImportRowStatus::SKIPPED], true)) {
            throw new \DomainException('This row cannot have a category.');
        }
        if (null !== $category) {
            if ($category->isArchived()) {
                throw new \DomainException('Category is archived.');
            }
            if ($category->getKind() !== $this->expectedCategoryKind()) {
                throw new \DomainException('Category kind does not match the amount.');
            }
        }
        $this->category = $category;
        $this->categorySuggested = false;
    }

    public function markImported(Transaction $transaction): void
    {
        if (ImportRowStatus::VALID !== $this->status) {
            throw new \LogicException('Only valid rows can be imported.');
        }
        $this->transaction = $transaction;
        $this->status = ImportRowStatus::IMPORTED;
    }

    private function expectedCategoryKind(): CategoryKind
    {
        return str_starts_with((string) $this->amount, '-') ? CategoryKind::EXPENSE : CategoryKind::INCOME;
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getBatch(): ImportBatch
    {
        return $this->batch;
    }

    public function getRowNumber(): int
    {
        return $this->rowNumber;
    }

    /** @return list<string> */
    public function getRawData(): array
    {
        return $this->rawData;
    }

    public function getTransactionDate(): ?\DateTimeImmutable
    {
        return $this->transactionDate;
    }

    /** @return numeric-string|null signed */
    public function getAmount(): ?string
    {
        /** @var numeric-string|null $amount */
        $amount = $this->amount;

        return $amount;
    }

    public function getDescription(): string
    {
        return $this->description;
    }

    public function getStatus(): ImportRowStatus
    {
        return $this->status;
    }

    public function getErrorCode(): ?RowError
    {
        return $this->errorCode;
    }

    public function getErrorMessage(): ?string
    {
        return $this->errorMessage;
    }

    public function isForced(): bool
    {
        return $this->forced;
    }

    public function getFingerprint(): ?string
    {
        return $this->fingerprint;
    }

    public function getCategory(): ?Category
    {
        return $this->category;
    }

    public function isCategorySuggested(): bool
    {
        return $this->categorySuggested;
    }

    public function getTransaction(): ?Transaction
    {
        return $this->transaction;
    }
}
