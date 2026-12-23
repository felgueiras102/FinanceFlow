<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Identity\Application\LeakedPasswords;

/** Os testes não falam com o Have I Been Pwned: só esta palavra-passe conta como divulgada. */
final class FakeLeakedPasswords implements LeakedPasswords
{
    public const string LEAKED = 'palavra-divulgada-1';

    public function contains(#[\SensitiveParameter] string $password): bool
    {
        return self::LEAKED === $password;
    }
}
