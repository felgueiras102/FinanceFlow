<?php

declare(strict_types=1);

namespace App\Ledger\Application;

use App\Identity\Application\Event\UserDeleting;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;

/** Apaga as transações, transferências, recorrências, categorias e contas de uma conta de utilizador que vai ser apagada. */
#[AsEventListener(priority: 0)]
final readonly class DeleteUserLedger
{
    public function __construct(private Connection $db)
    {
    }

    public function __invoke(UserDeleting $event): void
    {
        // cada tabela só depois das que apontam para ela; numa só instrução, os estornos e as subcategorias não estorvam
        foreach (['transaction', 'transfer', 'recurrence_rule', 'category', 'account'] as $table) {
            $this->db->executeStatement(\sprintf('DELETE FROM %s WHERE user_id = :user', $table), ['user' => $event->userId->toRfc4122()]);
        }
    }
}
