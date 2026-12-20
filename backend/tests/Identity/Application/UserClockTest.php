<?php

declare(strict_types=1);

namespace App\Tests\Identity\Application;

use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Clock\MockClock;

final class UserClockTest extends TestCase
{
    #[DataProvider('cases')]
    public function testTodayIsInTheUserTimezone(string $now, string $timezone, string $expected): void
    {
        $clock = new UserClock(new MockClock($now, 'UTC'));

        $today = $clock->today(new User('a@example.test', $timezone, 'pt-PT', 'EUR'));

        self::assertSame($expected, $today->format('Y-m-d H:i'));
        self::assertSame($timezone, $today->getTimezone()->getName());
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function cases(): iterable
    {
        yield 'Auckland já está no ano seguinte' => ['2026-12-31 23:30:00', 'Pacific/Auckland', '2027-01-01 00:00'];
        yield 'Los Angeles ainda está em dezembro' => ['2026-12-31 23:30:00', 'America/Los_Angeles', '2026-12-31 00:00'];
        yield 'Lisboa no verão (UTC+1)' => ['2027-06-30 23:30:00', 'Europe/Lisbon', '2027-07-01 00:00'];
        yield 'Los Angeles ainda em dezembro depois da meia-noite UTC' => ['2027-01-01 00:30:00', 'America/Los_Angeles', '2026-12-31 00:00'];
        yield 'Auckland há muito em janeiro' => ['2027-01-01 00:30:00', 'Pacific/Auckland', '2027-01-01 00:00'];
    }

    #[DataProvider('months')]
    public function testCurrentMonthIsInTheUserTimezone(string $now, string $timezone, string $from, string $to): void
    {
        $clock = new UserClock(new MockClock($now, 'UTC'));

        [$first, $last] = $clock->currentMonth(new User('a@example.test', $timezone, 'pt-PT', 'EUR'));

        self::assertSame([$from, $to], [$first->format('Y-m-d'), $last->format('Y-m-d')]);
    }

    /** @return iterable<string, array{string, string, string, string}> */
    public static function months(): iterable
    {
        yield 'Auckland: janeiro' => ['2026-12-31 23:30:00', 'Pacific/Auckland', '2027-01-01', '2027-01-31'];
        yield 'Los Angeles: dezembro' => ['2026-12-31 23:30:00', 'America/Los_Angeles', '2026-12-01', '2026-12-31'];
        yield 'Los Angeles: ainda dezembro à 00:30 UTC' => ['2027-01-01 00:30:00', 'America/Los_Angeles', '2026-12-01', '2026-12-31'];
        yield 'fevereiro de 28 dias, Auckland já em março' => ['2027-02-28 23:30:00', 'Pacific/Auckland', '2027-03-01', '2027-03-31'];
        yield 'fevereiro de 28 dias, Los Angeles' => ['2027-02-28 23:30:00', 'America/Los_Angeles', '2027-02-01', '2027-02-28'];
    }
}
