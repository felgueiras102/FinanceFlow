<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Identity\Application\Event\UserDeleting;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;

/** Apaga os objetivos e as contribuições de uma conta que vai ser apagada. */
#[AsEventListener(priority: 10)]
final readonly class DeleteUserGoals
{
    public function __construct(private Connection $db)
    {
    }

    public function __invoke(UserDeleting $event): void
    {
        $user = ['user' => $event->userId->toRfc4122()];
        $this->db->executeStatement('DELETE FROM goal_contribution WHERE goal_id IN (SELECT id FROM savings_goal WHERE user_id = :user)', $user);
        $this->db->executeStatement('DELETE FROM savings_goal WHERE user_id = :user', $user);
    }
}
