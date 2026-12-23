<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use App\Identity\Application\Event\UserDeleting;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;

/** Apaga os orçamentos de uma conta que vai ser apagada. */
#[AsEventListener(priority: 10)]
final readonly class DeleteUserBudgets
{
    public function __construct(private Connection $db)
    {
    }

    public function __invoke(UserDeleting $event): void
    {
        $this->db->executeStatement('DELETE FROM budget WHERE user_id = :user', ['user' => $event->userId->toRfc4122()]);
    }
}
