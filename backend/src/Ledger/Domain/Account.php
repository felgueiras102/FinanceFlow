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
    }

    public function archive(): void
    {
        $this->archived = true;
    }      // idempotente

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
