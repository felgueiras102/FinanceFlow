<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Infrastructure\TransactionRepository;
use App\Shared\Domain\UserOwned;
use Brick\Money\Money;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/** O montante é sempre positivo: a direção vem do tipo. */
#[ORM\Entity(repositoryClass: TransactionRepository::class)]
#[ORM\Index(name: 'idx_tx_account_date', columns: ['account_id', 'transaction_date'])]
#[ORM\Index(name: 'idx_tx_user_date', columns: ['user_id', 'transaction_date'])]
class Transaction implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $account;
    // null só nas pernas de transferência
    #[ORM\ManyToOne] private ?Category $category;
    #[ORM\Column(enumType: TransactionType::class)] private TransactionType $type;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $amount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $transactionDate;
    #[ORM\Column(length: 255)] private string $description;
    #[ORM\Column(enumType: TransactionStatus::class)] private TransactionStatus $status = TransactionStatus::CONFIRMED;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    private function __construct(User $user, Account $account, ?Category $category, TransactionType $type,
        Money $amount, \DateTimeImmutable $date, string $description)
    {
        if (!$amount->isPositive()) {
            throw new \DomainException('Amount must be positive.');
        }
        if ($amount->getCurrency()->getCurrencyCode() !== $account->getCurrency()) {
            throw new \DomainException('Currency must match the account currency.');
        }
        if (!$account->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Account belongs to another user.');
        }
        if (null !== $category && !$category->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Category belongs to another user.');
        }
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->account = $account;
        $this->category = $category;
        $this->type = $type;
        $this->amount = (string) $amount->getAmount();
        $this->currency = $account->getCurrency();
        $this->transactionDate = $date;
        $this->description = trim($description);
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    /** Cria um rendimento ou uma despesa. */
    public static function record(User $user, Account $account, Category $category, TransactionType $type,
        Money $amount, \DateTimeImmutable $date, string $description = ''): self
    {
        if ($type->isTransferLeg()) {
            throw new \DomainException('Transfers cannot be recorded as a single transaction.');
        }
        if ($account->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        if ($category->isArchived()) {
            throw new \DomainException('Category is archived.');
        }
        if ($category->getKind()->value !== $type->value) {
            throw new \DomainException('Category kind does not match transaction type.');
        }

        return new self($user, $account, $category, $type, $amount, $date, $description);
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getAccount(): Account
    {
        return $this->account;
    }

    public function getCategory(): ?Category
    {
        return $this->category;
    }

    public function getType(): TransactionType
    {
        return $this->type;
    }

    public function getAmount(): Money
    {
        return Money::of($this->amount, $this->currency);
    }

    public function getTransactionDate(): \DateTimeImmutable
    {
        return $this->transactionDate;
    }

    public function getDescription(): string
    {
        return $this->description;
    }

    public function getStatus(): TransactionStatus
    {
        return $this->status;
    }
}
