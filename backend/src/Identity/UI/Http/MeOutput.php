<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Domain\User;

final readonly class MeOutput
{
    private function __construct(
        public string $id,
        public string $email,
        public ?string $name,
        public bool $emailVerified,
        public string $timezone,
        public string $locale,
        public string $baseCurrency,
        public string $createdAt,
        /** Falso quando já há transações: a moeda base fica fixa. */
        public bool $canChangeBaseCurrency,
    ) {
    }

    public static function from(User $user, bool $canChangeBaseCurrency): self
    {
        return new self(
            (string) $user->getId(),
            $user->getEmail(),
            $user->getName(),
            $user->isEmailVerified(),
            $user->getTimezone(),
            $user->getLocale(),
            $user->getBaseCurrency(),
            $user->getCreatedAt()->format(\DATE_ATOM),
            $canChangeBaseCurrency,
        );
    }
}
