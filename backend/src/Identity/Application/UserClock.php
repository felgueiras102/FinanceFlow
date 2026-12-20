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

    /**
     * O primeiro e o último dia do mês atual do utilizador. Nas queries, usa ->format('Y-m-d'):
     * as datas estão no fuso dele e o format devolve o dia certo.
     *
     * @return array{0: \DateTimeImmutable, 1: \DateTimeImmutable}
     */
    public function currentMonth(User $user): array
    {
        $today = $this->today($user);

        return [$today->modify('first day of this month'), $today->modify('last day of this month')];
    }
}
