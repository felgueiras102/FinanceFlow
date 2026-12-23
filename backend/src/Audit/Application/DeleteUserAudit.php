<?php

declare(strict_types=1);

namespace App\Audit\Application;

use App\Identity\Application\Event\UserDeleting;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;

/** Apaga o registo de auditoria de uma conta que vai ser apagada: também são dados dela. */
#[AsEventListener(priority: 0)]
final readonly class DeleteUserAudit
{
    public function __construct(private Connection $db)
    {
    }

    public function __invoke(UserDeleting $event): void
    {
        $this->db->executeStatement('DELETE FROM audit_event WHERE user_id = :user', ['user' => $event->userId->toRfc4122()]);
    }
}
