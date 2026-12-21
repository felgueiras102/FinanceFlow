<?php

declare(strict_types=1);

namespace App\Import\Domain;

use App\Identity\Domain\User;
use App\Import\Infrastructure\ImportBatchRepository;
use App\Ledger\Domain\Account;
use App\Shared\Domain\UserOwned;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * One uploaded CSV file. The file itself is in var/imports/{env}/{id}.csv until the batch is
 * confirmed, discarded or expires.
 *
 * UPLOADED -> VALIDATED (mapping, can repeat) -> CONFIRMED; UPLOADED or VALIDATED -> EXPIRED after 24 hours.
 * Any batch that is not CONFIRMED can be discarded by its owner: it is deleted, with its rows and its file.
 */
#[ORM\Entity(repositoryClass: ImportBatchRepository::class)]
#[ORM\Table(name: 'import_batch')]
#[ORM\Index(name: 'idx_import_batch_user_created', columns: ['user_id', 'created_at'])]
#[ORM\Index(name: 'idx_import_batch_status_created', columns: ['status', 'created_at'])]
class ImportBatch implements UserOwned
{
    /** Unconfirmed batches expire this long after the upload. */
    public const string MAX_AGE = '24 hours';

    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $account;
    // the original name, only to show it: the file on disk uses the id
    #[ORM\Column(length: 255)] private string $filename;
    #[ORM\Column(length: 20)] private string $encoding;
    #[ORM\Column(length: 1)] private string $delimiter;
    #[ORM\Column(length: 20, enumType: ImportStatus::class)] private ImportStatus $status = ImportStatus::UPLOADED;
    // non-empty lines in the file on upload; data rows (without the header) after the mapping
    #[ORM\Column] private int $totalRows;
    #[ORM\Column] private int $validRows = 0;
    #[ORM\Column] private int $invalidRows = 0;
    #[ORM\Column] private int $duplicateRows = 0;
    #[ORM\Column] private int $skippedRows = 0;
    #[ORM\Column] private int $importedRows = 0;
    /** @var array<string, int|string|bool|null>|null */
    #[ORM\Column(type: Types::JSON, nullable: true)] private ?array $mapping = null;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    #[ORM\Column(nullable: true)] private ?\DateTimeImmutable $confirmedAt = null;
    public function __construct(User $user, Account $account, string $filename, string $encoding, string $delimiter, int $totalRows, \DateTimeImmutable $createdAt)
    {
        if (!$account->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Account belongs to another user.');
        }
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->account = $account;
        $this->filename = self::displayName($filename);
        $this->encoding = $encoding;
        $this->delimiter = $delimiter;
        $this->totalRows = $totalRows;
        // in UTC, from the ClockInterface, so that the expiry can be tested
        $this->createdAt = $createdAt;
    }

    /**
     * The client file name, safe to show: valid UTF-8, without the path, control characters or
     * bidirectional marks (U+202E can make "fatura\u{202E}vsc.exe" look like "fatura.csv").
     */
    private static function displayName(string $filename): string
    {
        $name = preg_replace('/\p{C}/u', '', mb_scrub($filename, 'UTF-8')) ?? '';
        $name = trim(basename(str_replace('\\', '/', $name)));

        return '' === $name || '.' === $name || '..' === $name ? 'import.csv' : mb_substr($name, 0, 255);
    }

    /**
     * The expiry job runs every hour, so a batch can be older than MAX_AGE and still be open.
     * Changes are refused from MAX_AGE on, as if the batch had expired.
     */
    public function assertNotExpired(\DateTimeImmutable $now): void
    {
        if (ImportStatus::EXPIRED === $this->status
            || (ImportStatus::CONFIRMED !== $this->status && $this->createdAt <= $now->setTimezone(new \DateTimeZone('UTC'))->modify('-'.self::MAX_AGE))) {
            throw ImportNotEditable::expired();
        }
    }

    private function notEditable(string $message): ImportNotEditable
    {
        return ImportStatus::EXPIRED === $this->status ? ImportNotEditable::expired() : new ImportNotEditable($message);
    }

    /** @param array<string, int|string|bool|null> $mapping */
    public function applyMapping(array $mapping): void
    {
        if (!\in_array($this->status, [ImportStatus::UPLOADED, ImportStatus::VALIDATED], true)) {
            throw $this->notEditable('This import can no longer be mapped.');
        }
        $this->mapping = $mapping;
    }

    public function markValidated(int $total, int $valid, int $invalid, int $duplicate): void
    {
        $this->status = ImportStatus::VALIDATED;
        $this->totalRows = $total;
        $this->validRows = $valid;
        $this->invalidRows = $invalid;
        $this->duplicateRows = $duplicate;
        $this->skippedRows = 0;
        $this->importedRows = 0;
    }

    public function assertReviewable(): void
    {
        if (ImportStatus::VALIDATED !== $this->status) {
            throw $this->notEditable('Rows can only change while the import is being reviewed.');
        }
    }

    /** @param array<string, int> $countsByStatus row status => number of rows */
    public function recount(array $countsByStatus): void
    {
        $this->validRows = $countsByStatus[ImportRowStatus::VALID->value] ?? 0;
        $this->invalidRows = $countsByStatus[ImportRowStatus::INVALID->value] ?? 0;
        $this->duplicateRows = $countsByStatus[ImportRowStatus::DUPLICATE->value] ?? 0;
        $this->skippedRows = $countsByStatus[ImportRowStatus::SKIPPED->value] ?? 0;
        $this->importedRows = $countsByStatus[ImportRowStatus::IMPORTED->value] ?? 0;
    }

    public function markConfirmed(int $imported, \DateTimeImmutable $at): void
    {
        if (ImportStatus::VALIDATED !== $this->status) {
            throw $this->notEditable('Import is not ready to confirm.');
        }
        $this->status = ImportStatus::CONFIRMED;
        $this->importedRows = $imported;
        $this->validRows = 0;
        $this->confirmedAt = $at;
    }

    /**
     * Nothing was written to the account until the confirmation, so the batch can be deleted. A
     * confirmed batch is the record of the transactions it created: it stays.
     */
    public function assertDiscardable(): void
    {
        if (ImportStatus::CONFIRMED === $this->status) {
            throw new ImportNotEditable('This import is already confirmed.', 'IMPORT_ALREADY_CONFIRMED');
        }
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getUser(): User
    {
        return $this->user;
    }

    public function getAccount(): Account
    {
        return $this->account;
    }

    public function getFilename(): string
    {
        return $this->filename;
    }

    public function getEncoding(): string
    {
        return $this->encoding;
    }

    public function getDelimiter(): string
    {
        return $this->delimiter;
    }

    public function getStatus(): ImportStatus
    {
        return $this->status;
    }

    public function getTotalRows(): int
    {
        return $this->totalRows;
    }

    public function getValidRows(): int
    {
        return $this->validRows;
    }

    public function getInvalidRows(): int
    {
        return $this->invalidRows;
    }

    public function getDuplicateRows(): int
    {
        return $this->duplicateRows;
    }

    public function getSkippedRows(): int
    {
        return $this->skippedRows;
    }

    public function getImportedRows(): int
    {
        return $this->importedRows;
    }

    /** @return array<string, int|string|bool|null>|null */
    public function getMapping(): ?array
    {
        return $this->mapping;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getConfirmedAt(): ?\DateTimeImmutable
    {
        return $this->confirmedAt;
    }
}
