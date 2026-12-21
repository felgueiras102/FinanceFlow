<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Infrastructure\TransferRepository;
use App\Shared\Domain\UserOwned;
use Brick\Money\Money;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * Movimento entre duas contas do mesmo utilizador: uma perna TRANSFER_OUT na origem e uma
 * TRANSFER_IN no destino. As pernas só mudam através da transferência.
 */
#[ORM\Entity(repositoryClass: TransferRepository::class)]
#[ORM\Index(name: 'idx_transfer_user_date', columns: ['user_id', 'transfer_date'])]
#[ORM\UniqueConstraint(name: 'uniq_transfer_reversal_of', columns: ['reversal_of_id'])]
class Transfer implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $fromAccount;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $toAccount;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $amount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $transferDate;
    #[ORM\Column(length: 255)] private string $description;
    #[ORM\Column(enumType: TransferStatus::class)] private TransferStatus $status = TransferStatus::CONFIRMED;
    // a transferência que esta compensa
    #[ORM\ManyToOne(targetEntity: self::class)] private ?Transfer $reversalOf = null;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** @var Collection<int, Transaction> */
    #[ORM\OneToMany(targetEntity: Transaction::class, mappedBy: 'transfer')]
    #[ORM\OrderBy(['type' => 'DESC'])] // TRANSFER_OUT antes de TRANSFER_IN
    private Collection $legs;

    private function __construct()
    {
    }

    /** Cria a transferência e as duas pernas. Quem chama faz persist de tudo (getLegs()). */
    public static function create(User $user, Account $from, Account $to, Money $amount,
        \DateTimeImmutable $date, string $description = ''): self
    {
        if ($from->getId()->equals($to->getId())) {
            throw new \DomainException('Choose a different destination account.');
        }
        if ($from->isArchived() || $to->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        $from->assertOpenOn($date);
        $to->assertOpenOn($date);

        return self::build($user, $from, $to, $amount, $date, $description);
    }

    /** Sem a regra das contas arquivadas, para um estorno ser sempre possível. */
    private static function build(User $user, Account $from, Account $to, Money $amount,
        \DateTimeImmutable $date, string $description): self
    {
        if ($from->getCurrency() !== $to->getCurrency()) {
            throw new \DomainException('Both accounts must use the same currency.');
        }
        self::assertAmount($amount, $from);

        $t = new self();
        $t->id = Uuid::v7();
        $t->user = $user;
        $t->fromAccount = $from;
        $t->toAccount = $to;
        $t->amount = (string) $amount->getAmount();
        $t->currency = $from->getCurrency();
        $t->transferDate = $date;
        $t->description = trim($description);
        $t->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        // o construtor da Transaction confirma que as duas contas são do utilizador
        $t->legs = new ArrayCollection([
            Transaction::transferLeg($t, $from, TransactionType::TRANSFER_OUT),
            Transaction::transferLeg($t, $to, TransactionType::TRANSFER_IN),
        ]);

        return $t;
    }

    /** Null mantém o valor atual. Aplica-se às duas pernas. */
    public function update(?Money $amount, ?\DateTimeImmutable $date, ?string $description): void
    {
        if (TransferStatus::REVERSED === $this->status) {
            throw new \DomainException('Reversed transfers cannot be edited.');
        }
        if (null !== $this->reversalOf) {
            throw new \DomainException('Reversals cannot be edited.');
        }
        if (null !== $date) {
            $this->fromAccount->assertOpenOn($date);
            $this->toAccount->assertOpenOn($date);
        }
        if (null !== $amount) {
            self::assertAmount($amount, $this->fromAccount);
            $this->amount = (string) $amount->getAmount();
        }
        $this->transferDate = $date ?? $this->transferDate;
        $this->description = null === $description ? $this->description : trim($description);

        foreach ($this->legs as $leg) {
            $leg->syncFromTransfer($this->getAmount(), $this->transferDate, $this->description);
        }
    }

    /** Cria a transferência inversa (destino → origem) e marca esta e as pernas como estornadas. */
    public function reverse(\DateTimeImmutable $today): self
    {
        if (TransferStatus::REVERSED === $this->status) {
            throw new TransferAlreadyReversed('Transfer is already reversed.');
        }
        if (null !== $this->reversalOf) {
            throw new \DomainException('A reversal cannot be reversed.');
        }
        $description = '' === $this->description ? 'Estorno' : mb_substr('Estorno: '.$this->description, 0, 255);

        $reversal = self::build($this->user, $this->toAccount, $this->fromAccount, $this->getAmount(), $today, $description);
        $reversal->reversalOf = $this;
        $this->status = TransferStatus::REVERSED;
        foreach ($this->legs as $leg) {
            $leg->markReversed();
        }

        return $reversal;
    }

    /**
     * Os campos editáveis, normalizados para se poderem comparar.
     *
     * @return array{amount: string, date: string, description: string}
     */
    public function snapshot(): array
    {
        return [
            'amount' => (string) $this->getAmount()->getAmount(),
            'date' => $this->transferDate->format('Y-m-d'),
            'description' => $this->description,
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

    public function getFromAccount(): Account
    {
        return $this->fromAccount;
    }

    public function getToAccount(): Account
    {
        return $this->toAccount;
    }

    public function getAmount(): Money
    {
        return Money::of($this->amount, $this->currency);
    }

    public function getTransferDate(): \DateTimeImmutable
    {
        return $this->transferDate;
    }

    public function getDescription(): string
    {
        return $this->description;
    }

    public function getStatus(): TransferStatus
    {
        return $this->status;
    }

    public function getReversalOf(): ?self
    {
        return $this->reversalOf;
    }

    /** @return list<Transaction> */
    public function getLegs(): array
    {
        return array_values($this->legs->toArray());
    }
}
