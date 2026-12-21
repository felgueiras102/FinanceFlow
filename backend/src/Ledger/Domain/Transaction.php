<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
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
#[ORM\UniqueConstraint(name: 'uniq_tx_reversal_of', columns: ['reversal_of_id'])]
// o gerador de recorrências depende deste índice (ON CONFLICT DO NOTHING) para nunca duplicar;
// o "where" fica escrito como o PostgreSQL o devolve, senão o schema:validate vê uma diferença
#[ORM\UniqueConstraint(name: 'uniq_tx_rule_occurrence', columns: ['recurrence_rule_id', 'occurrence_date'], options: ['where' => '(recurrence_rule_id IS NOT NULL)'])]
// the CSV import looks for duplicates by fingerprint
#[ORM\Index(name: 'idx_tx_import_fingerprint', columns: ['import_fingerprint'], options: ['where' => '(import_fingerprint IS NOT NULL)'])]
class Transaction implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $account;
    // null nas pernas de transferência e nas transações importadas sem categoria
    #[ORM\ManyToOne] private ?Category $category;
    #[ORM\Column(enumType: TransactionType::class)] private TransactionType $type;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $amount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $transactionDate;
    #[ORM\Column(length: 255)] private string $description;
    #[ORM\Column(enumType: TransactionStatus::class)] private TransactionStatus $status = TransactionStatus::CONFIRMED;
    // a transação que esta compensa
    #[ORM\ManyToOne(targetEntity: self::class)] private ?Transaction $reversalOf = null;
    // só nas pernas de transferência
    #[ORM\ManyToOne(inversedBy: 'legs')] private ?Transfer $transfer = null;
    // só nas transações geradas por uma regra de recorrência: a regra e a ocorrência que as geraram
    #[ORM\ManyToOne] private ?RecurrenceRule $recurrenceRule = null;
    #[ORM\Column(type: 'date_immutable', nullable: true)] private ?\DateTimeImmutable $occurrenceDate = null;
    // only on transactions created by a CSV import: the fingerprint of the bank movement
    #[ORM\Column(length: 64, nullable: true)] private ?string $importFingerprint = null;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    private function __construct(User $user, Account $account, ?Category $category, TransactionType $type,
        Money $amount, \DateTimeImmutable $date, string $description)
    {
        self::assertAmount($amount, $account);
        if (!$account->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Account belongs to another user.');
        }
        if (null !== $category) {
            self::assertCategoryOwner($category, $user);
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
        self::assertCategoryUsable($category, $type);
        $account->assertOpenOn($date);

        return new self($user, $account, $category, $type, $amount, $date, $description);
    }

    /**
     * Creates an income or an expense from a CSV row. The category is optional, and the
     * fingerprint is used to detect the same movement in later imports.
     */
    public static function imported(User $user, Account $account, ?Category $category, TransactionType $type,
        Money $amount, \DateTimeImmutable $date, string $description, string $fingerprint): self
    {
        if ($type->isTransferLeg()) {
            throw new \DomainException('Transfers cannot be imported.');
        }
        if ($account->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        if (null !== $category) {
            self::assertCategoryUsable($category, $type);
        }
        $account->assertOpenOn($date);
        $transaction = new self($user, $account, $category, $type, $amount, $date, $description);
        $transaction->importFingerprint = $fingerprint;

        return $transaction;
    }

    /** Só a Transfer cria pernas. As pernas não têm categoria. */
    public static function transferLeg(Transfer $transfer, Account $account, TransactionType $type): self
    {
        if (!$type->isTransferLeg()) {
            throw new \DomainException('Not a transfer leg type.');
        }
        $leg = new self($transfer->getUser(), $account, null, $type,
            $transfer->getAmount(), $transfer->getTransferDate(), $transfer->getDescription());
        $leg->transfer = $transfer;

        return $leg;
    }

    /** Só a Transfer chama isto: as pernas nunca se editam sozinhas. */
    public function syncFromTransfer(Money $amount, \DateTimeImmutable $date, string $description): void
    {
        if (null === $this->transfer) {
            throw new \LogicException('Not a transfer leg.');
        }
        self::assertAmount($amount, $this->account);
        $this->amount = (string) $amount->getAmount();
        $this->transactionDate = $date;
        $this->description = $description;
    }

    /** Só a Transfer chama isto, ao ser estornada. */
    public function markReversed(): void
    {
        if (null === $this->transfer) {
            throw new \LogicException('Not a transfer leg.');
        }
        $this->status = TransactionStatus::REVERSED;
    }

    /** Null mantém o valor atual. Se alguma regra falhar, nada é alterado. */
    public function edit(?string $description, ?Category $category, ?\DateTimeImmutable $date, ?Money $amount): void
    {
        if ($this->type->isTransferLeg()) {
            throw new \DomainException('Transfer legs are edited through the transfer.');
        }
        if (TransactionStatus::REVERSED === $this->status) {
            throw new \DomainException('Reversed transactions cannot be edited.');
        }
        if (null !== $this->reversalOf) {
            throw new \DomainException('Reversals cannot be edited.');
        }
        // manter a categoria atual é válido, mesmo que entretanto tenha sido arquivada
        if (null !== $category && $category !== $this->category) {
            self::assertCategoryOwner($category, $this->user);
            self::assertCategoryUsable($category, $this->type);
        }
        if (null !== $date) {
            $this->account->assertOpenOn($date);
        }
        if (null !== $amount) {
            self::assertAmount($amount, $this->account);
            $this->amount = (string) $amount->getAmount();
        }
        $this->category = $category ?? $this->category;
        $this->transactionDate = $date ?? $this->transactionDate;
        $this->description = null === $description ? $this->description : trim($description);
    }

    /**
     * Cria a transação compensatória e marca esta como estornada.
     *
     * Funciona com a conta ou a categoria arquivadas. A categoria mantém-se, apesar de o tipo
     * ser o oposto, para o efeito líquido na categoria ser zero.
     */
    public function reverse(\DateTimeImmutable $today): self
    {
        if (TransactionStatus::REVERSED === $this->status) {
            throw new TransactionAlreadyReversed('Transaction is already reversed.');
        }
        if (null !== $this->reversalOf) {
            throw new \DomainException('A reversal cannot be reversed.');
        }
        $opposite = match ($this->type) {
            TransactionType::INCOME => TransactionType::EXPENSE,
            TransactionType::EXPENSE => TransactionType::INCOME,
            default => throw new \DomainException('Transfer legs are reversed through the transfer.'),
        };
        $description = '' === $this->description ? 'Estorno' : mb_substr('Estorno: '.$this->description, 0, 255);

        $reversal = new self($this->user, $this->account, $this->category, $opposite, $this->getAmount(), $today, $description);
        $reversal->reversalOf = $this;
        $this->status = TransactionStatus::REVERSED;

        return $reversal;
    }

    /**
     * Os campos editáveis, normalizados para se poderem comparar.
     *
     * @return array{description: string, categoryId: ?string, date: string, amount: string}
     */
    public function snapshot(): array
    {
        return [
            'description' => $this->description,
            'categoryId' => $this->category?->getId()->toRfc4122(),
            'date' => $this->transactionDate->format('Y-m-d'),
            'amount' => (string) $this->getAmount()->getAmount(),
        ];
    }

    private static function assertAmount(Money $amount, Account $account): void
    {
        if (!$amount->isPositive()) {
            throw new \DomainException('Amount must be positive.');
        }
        if ($amount->getCurrency()->getCurrencyCode() !== $account->getCurrency()) {
            throw new \DomainException('Currency must match the account currency.');
        }
    }

    private static function assertCategoryOwner(Category $category, User $user): void
    {
        if (!$category->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Category belongs to another user.');
        }
    }

    private static function assertCategoryUsable(Category $category, TransactionType $type): void
    {
        if ($category->isArchived()) {
            throw new \DomainException('Category is archived.');
        }
        if ($category->getKind()->value !== $type->value) {
            throw new \DomainException('Category kind does not match transaction type.');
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

    public function getReversalOf(): ?self
    {
        return $this->reversalOf;
    }

    public function getTransfer(): ?Transfer
    {
        return $this->transfer;
    }

    public function getRecurrenceRule(): ?RecurrenceRule
    {
        return $this->recurrenceRule;
    }

    public function getOccurrenceDate(): ?\DateTimeImmutable
    {
        return $this->occurrenceDate;
    }

    public function getImportFingerprint(): ?string
    {
        return $this->importFingerprint;
    }
}
