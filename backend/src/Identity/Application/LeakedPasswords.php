<?php

declare(strict_types=1);

namespace App\Identity\Application;

interface LeakedPasswords
{
    /** A palavra-passe aparece numa fuga de dados conhecida? Se não for possível saber, é false. */
    public function contains(#[\SensitiveParameter] string $password): bool;
}
