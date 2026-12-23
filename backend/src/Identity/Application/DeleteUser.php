<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Application\Event\UserDeleting;
use App\Identity\Domain\User;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Contracts\EventDispatcher\EventDispatcherInterface;

/** Apaga a conta e tudo o que lhe pertence, sem volta atrás. */
final readonly class DeleteUser
{
    public function __construct(
        private Connection $db,
        private EntityManagerInterface $em,
        private EventDispatcherInterface $events,
        private SessionRevoker $sessions,
    ) {
    }

    public function __invoke(User $user): void
    {
        $event = new UserDeleting($user->getId());
        $id = ['id' => $user->getId()->toRfc4122()];

        $this->db->transactional(function () use ($user, $event, $id): void {
            // quem estiver a gravar dados deste utilizador (outro separador, o worker) espera, e depois falha
            $this->db->executeStatement('SELECT 1 FROM app_user WHERE id = :id FOR UPDATE', $id);
            $this->events->dispatch($event);
            $this->sessions->revokeAllFor($user);
            // os pedidos de recuperação vão com ele (ON DELETE CASCADE)
            $this->db->executeStatement('DELETE FROM app_user WHERE id = :id', $id);
        });

        $this->em->clear();   // nada do que estava em memória existe já
        $event->committed();
    }
}
