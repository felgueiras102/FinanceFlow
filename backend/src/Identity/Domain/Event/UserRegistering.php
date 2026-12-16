<?php

declare(strict_types=1);

namespace App\Identity\Domain\Event;

use Symfony\Component\Uid\Uuid;

/**
 * Disparado dentro da transação do registo: se um listener falhar, o utilizador não fica gravado.
 * Para efeitos externos, como enviar emails, usa UserRegistered, que só é disparado depois do commit.
 */
final readonly class UserRegistering
{
    public function __construct(public Uuid $userId)
    {
    }
}
