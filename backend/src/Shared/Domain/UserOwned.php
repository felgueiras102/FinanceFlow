<?php

declare(strict_types=1);

namespace App\Shared\Domain;

use Symfony\Component\Uid\Uuid;

/** Recurso que pertence a um utilizador. Na entidade, a relação com o dono chama-se sempre "user". */
interface UserOwned
{
    public function getOwnerId(): Uuid;
}
