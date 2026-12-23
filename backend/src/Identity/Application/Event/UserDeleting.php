<?php

declare(strict_types=1);

namespace App\Identity\Application\Event;

use Symfony\Component\Uid\Uuid;

/**
 * Disparado dentro da transação que apaga uma conta, com a linha do utilizador bloqueada. Cada módulo
 * apaga o que guarda dele; se um falhar, não se apaga nada.
 *
 * As chaves estrangeiras mandam na ordem, dada pela prioridade: primeiro quem aponta para outros
 * (importações, orçamentos e objetivos, a 10) e só depois as contas, categorias e transações (0).
 */
final class UserDeleting
{
    /** @var list<\Closure(): void> */
    private array $afterCommit = [];

    public function __construct(public readonly Uuid $userId)
    {
    }

    /**
     * Para o que não volta atrás com a transação, como apagar ficheiros.
     *
     * @param \Closure(): void $task
     */
    public function afterCommit(\Closure $task): void
    {
        $this->afterCommit[] = $task;
    }

    public function committed(): void
    {
        foreach ($this->afterCommit as $task) {
            $task();
        }
    }
}
