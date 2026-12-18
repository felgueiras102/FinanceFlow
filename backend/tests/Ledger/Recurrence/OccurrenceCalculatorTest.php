<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Recurrence;

use App\Ledger\Domain\Recurrence\Frequency;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\Schedule;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class OccurrenceCalculatorTest extends TestCase
{
    private OccurrenceCalculator $calc;

    protected function setUp(): void
    {
        $this->calc = new OccurrenceCalculator();
    }

    /**
     * @param list<\DateTimeImmutable> $dates
     *
     * @return list<string>
     */
    private static function days(array $dates): array
    {
        return array_map(static fn (\DateTimeImmutable $d): string => $d->format('Y-m-d'), $dates);
    }

    #[DataProvider('nthCases')]
    public function testNth(Frequency $f, int $interval, ?int $day, string $start, int $n, string $expected): void
    {
        $s = new Schedule($f, $interval, $day, new \DateTimeImmutable($start));
        self::assertSame($expected, $this->calc->nth($s, $n)?->format('Y-m-d'));
    }

    /** @return iterable<string, array{Frequency, int, ?int, string, int, string}> */
    public static function nthCases(): iterable
    {
        yield 'dia 31 em fevereiro (ano normal)' => [Frequency::MONTHLY, 1, 31, '2027-01-31', 1, '2027-02-28'];
        yield 'dia 31 em fevereiro (ano bissexto)' => [Frequency::MONTHLY, 1, 31, '2028-01-31', 1, '2028-02-29'];
        yield 'volta a 31 (sem deriva)' => [Frequency::MONTHLY, 1, 31, '2027-01-31', 2, '2027-03-31'];
        yield '30 de abril' => [Frequency::MONTHLY, 1, 31, '2027-03-31', 1, '2027-04-30'];
        yield 'de 2 em 2 meses' => [Frequency::MONTHLY, 2, 31, '2027-01-31', 2, '2027-05-31'];
        yield 'dia antes do início' => [Frequency::MONTHLY, 1, 5, '2027-01-20', 0, '2027-02-05'];
        yield 'sem dia usa o do início' => [Frequency::MONTHLY, 1, null, '2027-01-15', 3, '2027-04-15'];
        yield 'atravessa o ano' => [Frequency::MONTHLY, 1, 10, '2027-11-10', 2, '2028-01-10'];
        yield 'anual 29/02 → 28/02' => [Frequency::YEARLY, 1, 29, '2028-02-29', 1, '2029-02-28'];
        yield 'anual 29/02 bissexto' => [Frequency::YEARLY, 1, 29, '2028-02-29', 4, '2032-02-29'];
        yield 'anual de 2 em 2' => [Frequency::YEARLY, 2, 15, '2027-06-15', 1, '2029-06-15'];
        yield 'anual com o dia já passado' => [Frequency::YEARLY, 1, 5, '2027-06-20', 0, '2028-06-05'];
        yield 'semanal' => [Frequency::WEEKLY, 1, null, '2027-01-04', 1, '2027-01-11'];
        yield 'semanal de 2 em 2' => [Frequency::WEEKLY, 2, null, '2027-01-04', 3, '2027-02-15'];
        yield 'diária' => [Frequency::DAILY, 1, null, '2027-02-27', 2, '2027-03-01'];
        yield 'diária de 3 em 3' => [Frequency::DAILY, 3, null, '2028-02-27', 1, '2028-03-01'];
    }

    public function testEndDateStopsOccurrences(): void
    {
        $s = new Schedule(Frequency::MONTHLY, 1, 31, new \DateTimeImmutable('2027-01-31'), new \DateTimeImmutable('2027-03-15'));

        self::assertNull($this->calc->nth($s, 2));
        self::assertNull($this->calc->next($s, new \DateTimeImmutable('2027-02-28')));
        self::assertSame(['2027-01-31', '2027-02-28'], self::days(
            $this->calc->between($s, new \DateTimeImmutable('2027-01-01'), new \DateTimeImmutable('2027-12-31')),
        ));
    }

    public function testEndDateIsInclusive(): void
    {
        $s = new Schedule(Frequency::WEEKLY, 1, null, new \DateTimeImmutable('2027-01-04'), new \DateTimeImmutable('2027-01-18'));

        self::assertSame(['2027-01-04', '2027-01-11', '2027-01-18'], self::days(
            $this->calc->between($s, new \DateTimeImmutable('2027-01-01'), new \DateTimeImmutable('2027-12-31')),
        ));
    }

    public function testBetweenMonthEnds(): void
    {
        $s = new Schedule(Frequency::MONTHLY, 1, 31, new \DateTimeImmutable('2027-01-31'));

        self::assertSame(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'], self::days(
            $this->calc->between($s, new \DateTimeImmutable('2027-01-01'), new \DateTimeImmutable('2027-06-30')),
        ));
        self::assertSame(['2027-04-30', '2027-05-31'], self::days(
            $this->calc->between($s, new \DateTimeImmutable('2027-04-01'), new \DateTimeImmutable('2027-05-31')),
        ));
        self::assertSame([], $this->calc->between($s, new \DateTimeImmutable('2027-04-01'), new \DateTimeImmutable('2027-04-29')));
    }

    public function testNextDoesNotDrift(): void
    {
        $s = new Schedule(Frequency::MONTHLY, 1, 31, new \DateTimeImmutable('2027-01-31'));

        self::assertSame('2027-02-28', $this->calc->next($s, new \DateTimeImmutable('2027-01-31'))?->format('Y-m-d'));
        self::assertSame('2027-03-31', $this->calc->next($s, new \DateTimeImmutable('2027-02-28'))?->format('Y-m-d'));
        self::assertSame('2027-01-31', $this->calc->next($s, new \DateTimeImmutable('2026-06-01'))?->format('Y-m-d'));
    }

    public function testFirstOnOrAfter(): void
    {
        $s = new Schedule(Frequency::MONTHLY, 1, 31, new \DateTimeImmutable('2027-01-31'));

        self::assertSame('2027-01-31', $this->calc->firstOnOrAfter($s, new \DateTimeImmutable('2027-01-31'))?->format('Y-m-d'));
        self::assertSame('2027-05-31', $this->calc->firstOnOrAfter($s, new \DateTimeImmutable('2027-05-10'))?->format('Y-m-d'));
        self::assertSame('2027-01-31', $this->calc->firstOnOrAfter($s, new \DateTimeImmutable('2020-01-01'))?->format('Y-m-d'));
    }

    public function testFirstOnOrAfterIgnoresTimezoneOfTheArgument(): void
    {
        $s = new Schedule(Frequency::DAILY, 1, null, new \DateTimeImmutable('2027-05-01'));
        $todayInAuckland = new \DateTimeImmutable('2027-05-10 00:00', new \DateTimeZone('Pacific/Auckland'));

        self::assertSame('2027-05-10', $this->calc->firstOnOrAfter($s, $todayInAuckland)?->format('Y-m-d'));
    }

    public function testNegativeIndexIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->calc->nth(new Schedule(Frequency::DAILY, 1, null, new \DateTimeImmutable('2027-05-01')), -1);
    }

    #[DataProvider('invalidSchedules')]
    public function testInvalidScheduleIsRejected(int $interval, ?int $day, string $start, ?string $end): void
    {
        $this->expectException(\InvalidArgumentException::class);
        new Schedule(Frequency::MONTHLY, $interval, $day, new \DateTimeImmutable($start), null === $end ? null : new \DateTimeImmutable($end));
    }

    /** @return iterable<string, array{int, ?int, string, ?string}> */
    public static function invalidSchedules(): iterable
    {
        yield 'intervalo 0' => [0, null, '2027-01-01', null];
        yield 'dia 0' => [1, 0, '2027-01-01', null];
        yield 'dia 32' => [1, 32, '2027-01-01', null];
        yield 'fim antes do início' => [1, null, '2027-03-01', '2027-02-01'];
    }
}
