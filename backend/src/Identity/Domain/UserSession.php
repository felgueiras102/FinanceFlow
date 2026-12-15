<?php

declare(strict_types=1);

namespace App\Identity\Domain;

use App\Identity\Infrastructure\Doctrine\DoctrineUserSessionRepository;
use App\Shared\Domain\UserOwned;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/** Metadados de uma sessão aberta. O ID público é o $id; o $sessionId é o valor do cookie e nunca sai da API. */
#[ORM\Entity(repositoryClass: DoctrineUserSessionRepository::class)]
#[ORM\Table(name: 'user_session')]
#[ORM\Index(name: 'idx_user_session_user', columns: ['user_id'])]
class UserSession implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\Column(length: 128, unique: true)] private string $sessionId;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')] private User $user;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    #[ORM\Column] private \DateTimeImmutable $lastSeenAt;
    #[ORM\Column(length: 60)] private string $userAgent;
    public function __construct(User $user, string $sessionId, ?string $userAgent)
    {
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->sessionId = $sessionId;
        $this->userAgent = self::summarizeUserAgent($userAgent);
        $this->createdAt = $this->lastSeenAt = new \DateTimeImmutable();
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getSessionId(): string
    {
        return $this->sessionId;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getLastSeenAt(): \DateTimeImmutable
    {
        return $this->lastSeenAt;
    }

    public function getUserAgent(): string
    {
        return $this->userAgent;
    }

    /** Só é guardado um resumo ("Firefox em Windows"), não o user agent completo. */
    public static function summarizeUserAgent(?string $userAgent): string
    {
        $userAgent ??= '';
        $browser = match (true) {
            str_contains($userAgent, 'Edg/') => 'Edge',
            str_contains($userAgent, 'Firefox/') => 'Firefox',
            str_contains($userAgent, 'Chrome/') => 'Chrome',
            str_contains($userAgent, 'Safari/') => 'Safari',
            str_starts_with($userAgent, 'curl/') => 'curl',
            default => 'Outro',
        };
        $os = match (true) {
            str_contains($userAgent, 'Windows') => 'Windows',
            str_contains($userAgent, 'Android') => 'Android',
            str_contains($userAgent, 'iPhone'), str_contains($userAgent, 'iPad') => 'iOS',
            str_contains($userAgent, 'Mac OS X') => 'macOS',
            str_contains($userAgent, 'Linux') => 'Linux',
            default => null,
        };

        return null !== $os ? "$browser em $os" : $browser;
    }
}
