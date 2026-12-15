<?php

declare(strict_types=1);

namespace App\Identity\Domain;

use App\Identity\Infrastructure\Doctrine\DoctrineUserRepository;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Uid\Uuid;

#[ORM\Entity(repositoryClass: DoctrineUserRepository::class)]
#[ORM\Table(name: 'app_user')]
#[ORM\UniqueConstraint(name: 'uniq_user_email', columns: ['email'])]
class User implements UserInterface, PasswordAuthenticatedUserInterface
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\Column(length: 180)] private string $email;
    #[ORM\Column] private string $passwordHash;
    #[ORM\Column(length: 20)] private string $status = 'ACTIVE';
    #[ORM\Column(nullable: true)] private ?\DateTimeImmutable $emailVerifiedAt = null;
    #[ORM\Column(length: 64)] private string $timezone;
    #[ORM\Column(length: 10)] private string $locale;
    #[ORM\Column(length: 3)] private string $baseCurrency;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    public function __construct(string $email, string $timezone, string $locale, string $baseCurrency)
    {
        $this->id = Uuid::v7();
        $this->email = self::normalizeEmail($email);
        $this->timezone = $timezone;
        $this->locale = $locale;
        $this->baseCurrency = strtoupper($baseCurrency);
        $this->createdAt = new \DateTimeImmutable();
    }

    public static function normalizeEmail(string $email): string
    {
        return mb_strtolower(trim($email));
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getEmail(): string
    {
        return $this->email;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function getEmailVerifiedAt(): ?\DateTimeImmutable
    {
        return $this->emailVerifiedAt;
    }

    public function isEmailVerified(): bool
    {
        return null !== $this->emailVerifiedAt;
    }

    public function markEmailVerified(\DateTimeImmutable $at): void
    {
        $this->emailVerifiedAt ??= $at;   // idempotente: não altera a data da primeira verificação
    }

    public function getTimezone(): string
    {
        return $this->timezone;
    }

    public function getLocale(): string
    {
        return $this->locale;
    }

    public function getBaseCurrency(): string
    {
        return $this->baseCurrency;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getUserIdentifier(): string
    {
        \assert('' !== $this->email);

        return $this->email;
    }

    /** @return list<string> */
    public function getRoles(): array
    {
        return ['ROLE_USER'];
    }

    public function getPassword(): string
    {
        return $this->passwordHash;
    }

    public function setPasswordHash(string $hash): void
    {
        $this->passwordHash = $hash;
    }

    public function updatePreferences(?string $timezone, ?string $locale, ?string $baseCurrency): void
    {
        $this->timezone = $timezone ?? $this->timezone;
        $this->locale = $locale ?? $this->locale;
        $this->baseCurrency = $baseCurrency !== null ? strtoupper($baseCurrency) : $this->baseCurrency;
    }
}
