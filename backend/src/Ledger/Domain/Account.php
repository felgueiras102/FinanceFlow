<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Infrastructure\AccountRepository;
use App\Shared\Domain\UserOwned;
use Brick\Money\Money;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

#[ORM\Entity(repositoryClass: AccountRepository::class)]
#[ORM\Index(name: 'idx_account_user', columns: ['user_id'])]
class Account implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\Column(length: 100)] private string $name;
    #[ORM\Column(enumType: AccountType::class)] private AccountType $type;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $openingBalance;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $openingDate;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column] private bool $archived = false;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** Só nos cartões, e informativo: nunca entra no saldo nem impede transações. */
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4, nullable: true)] private ?string $creditLimit = null;
    #[ORM\Column(nullable: true)] private ?\DateTimeImmutable $archivedAt = null;
    public function __construct(User $user, string $name, AccountType $type, Money $openingBalance, \DateTimeImmutable $openingDate)
    {
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->rename($name);
        $this->type = $type;
        // o saldo de abertura pode ser 0 ou negativo (ex.: cartão de crédito); por isso não usa a MoneyFactory
        $this->openingBalance = (string) $openingBalance->getAmount();
        $this->currency = $openingBalance->getCurrency()->getCurrencyCode();
        $this->openingDate = $openingDate;
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    public function rename(string $name): void
    {
        $this->name = trim($name);
    }

    public function changeType(AccountType $type): void
    {
        $this->type = $type;
        if (AccountType::CREDIT_CARD !== $type) {
            $this->creditLimit = null; // só os cartões têm limite (chk_account_credit_limit)
        }
    }

    /** null apaga o limite. */
    public function changeCreditLimit(?Money $limit): void
    {
        if (null !== $limit) {
            if (AccountType::CREDIT_CARD !== $this->type) {
                throw new \DomainException('Only credit cards have a credit limit.');
            }
            if (!$limit->isPositive() || $limit->getCurrency()->getCurrencyCode() !== $this->currency) {
                throw new \DomainException('The credit limit must be positive and in the account currency.');
            }
        }
        $this->creditLimit = null === $limit ? null : (string) $limit->getAmount();
    }

    public function getCreditLimit(): ?Money
    {
        return null === $this->creditLimit ? null : Money::of($this->creditLimit, $this->currency);
    }

    /** Idempotente: arquivar de novo não muda a data. */
    public function archive(): void
    {
        if (!$this->archived) {
            $this->archived = true;
            $this->archivedAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        }
    }

    /** null nas contas arquivadas antes de esta data ser guardada. */
    public function getArchivedAt(): ?\DateTimeImmutable
    {
        return $this->archivedAt;
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getUser(): User
    {
        return $this->user;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function getType(): AccountType
    {
        return $this->type;
    }

    public function getOpeningBalance(): Money
    {
        return Money::of($this->openingBalance, $this->currency);
    }

    public function getOpeningDate(): \DateTimeImmutable
    {
        return $this->openingDate;
    }

    public function getCurrency(): string
    {
        return $this->currency;
    }

    public function isArchived(): bool
    {
        return $this->archived;
    }
}
