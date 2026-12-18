<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\User;
use Psr\Clock\ClockInterface;

/** "Hoje" no fuso do utilizador. Nos testes, o relógio controla-se com ClockSensitiveTrait::mockTime(). */
final readonly class UserClock
{
    public function __construct(private ClockInterface $clock)
    {
    }

    public function today(User $user): \DateTimeImmutable
    {
        return $this->clock->now()->setTimezone(new \DateTimeZone($user->getTimezone()))->setTime(0, 0);
    }
}
