<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Identity\Application\Event\UserDeleting;
use App\Import\Infrastructure\ImportFiles;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Uid\Uuid;

/** Apaga as importações de uma conta que vai ser apagada, com as linhas (ON DELETE CASCADE) e os ficheiros CSV. */
#[AsEventListener(priority: 10)]
final readonly class DeleteUserImports
{
    public function __construct(private Connection $db, private ImportFiles $files)
    {
    }

    public function __invoke(UserDeleting $event): void
    {
        $ids = $this->db->fetchFirstColumn('DELETE FROM import_batch WHERE user_id = :user RETURNING id', ['user' => $event->userId->toRfc4122()]);
        $batches = array_map(static fn (mixed $id): Uuid => Uuid::fromString(\is_string($id) ? $id : ''), $ids);
        $event->afterCommit(function () use ($batches): void {
            $this->files->remove(...$batches);
        });
    }
}
