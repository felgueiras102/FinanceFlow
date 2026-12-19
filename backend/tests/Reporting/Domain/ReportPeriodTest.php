<?php

declare(strict_types=1);

namespace App\Tests\Reporting\Domain;

use App\Reporting\Domain\ReportPeriod;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ReportPeriodTest extends TestCase
{
    #[DataProvider('previousPeriods')]
    public function testPrevious(string $from, string $to, string $expectedFrom, string $expectedTo): void
    {
        $previous = ReportPeriod::fromStrings($from, $to)->previous();

        self::assertSame([$expectedFrom, $expectedTo], [$previous->from->format('Y-m-d'), $previous->to->format('Y-m-d')]);
    }

    /** @return iterable<string, array{string, string, string, string}> */
    public static function previousPeriods(): iterable
    {
        yield 'mês completo' => ['2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30'];
        yield 'trimestre completo' => ['2026-10-01', '2026-12-31', '2026-07-01', '2026-09-30'];
        yield 'março de ano bissexto' => ['2028-03-01', '2028-03-31', '2028-02-01', '2028-02-29'];
        yield 'meses completos entre anos' => ['2026-12-01', '2027-01-31', '2026-10-01', '2026-11-30'];
        yield '7 dias' => ['2026-12-10', '2026-12-16', '2026-12-03', '2026-12-09'];
        yield 'parte de um mês' => ['2026-12-01', '2026-12-15', '2026-11-16', '2026-11-30'];
        yield 'um dia' => ['2026-03-01', '2026-03-01', '2026-02-28', '2026-02-28'];
    }

    public function testMonthOfAndDays(): void
    {
        $period = ReportPeriod::monthOf(new \DateTimeImmutable('2028-02-17 23:59:00'));

        self::assertSame(['2028-02-01', '2028-02-29', 29], [$period->from->format('Y-m-d'), $period->to->format('Y-m-d'), $period->days()]);
        self::assertTrue($period->isWholeMonths());
    }

    public function testToBeforeFromIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        ReportPeriod::fromStrings('2026-12-31', '2026-12-01');
    }

    public function testInvalidDateIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        ReportPeriod::fromStrings('2026-02-30', '2026-03-01');
    }
}
