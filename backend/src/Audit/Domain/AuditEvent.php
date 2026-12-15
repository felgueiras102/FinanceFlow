<?php

declare(strict_types=1);

namespace App\Audit\Domain;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

#[ORM\Entity]
#[ORM\Table(name: 'audit_event')]
#[ORM\Index(name: 'idx_audit_event_user_created', columns: ['user_id', 'created_at'])]
class AuditEvent
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\Column(type: UuidType::NAME)] private Uuid $userId;
    #[ORM\Column(length: 64)] private string $action;
    #[ORM\Column(length: 64)] private string $resourceType;
    #[ORM\Column(type: UuidType::NAME, nullable: true)] private ?Uuid $resourceId;
    /** @var array<string, mixed> */
    #[ORM\Column(type: Types::JSON)] private array $changes;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** @param array<string, mixed> $changes */
    public function __construct(Uuid $userId, string $action, string $resourceType, ?Uuid $resourceId, array $changes)
    {
        $this->id = Uuid::v7();
        $this->userId = $userId;
        $this->action = $action;
        $this->resourceType = $resourceType;
        $this->resourceId = $resourceId;
        $this->changes = $changes;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getAction(): string
    {
        return $this->action;
    }

    public function getUserId(): Uuid
    {
        return $this->userId;
    }

    /** @return array<string, mixed> */
    public function getChanges(): array
    {
        return $this->changes;
    }
}
