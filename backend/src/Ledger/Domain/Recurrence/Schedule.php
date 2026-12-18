<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

/** O calendário de uma regra de recorrência. As datas são dias de calendário, sem hora nem fuso. */
final readonly class Schedule
{
    public \DateTimeImmutable $start;
    public ?\DateTimeImmutable $end;

    public function __construct(
        public Frequency $frequency,
        public int $interval,
        public ?int $dayOfMonth,
        \DateTimeImmutable $start,
        ?\DateTimeImmutable $end = null,
    ) {
        if ($interval < 1) {
            throw new \InvalidArgumentException('Interval must be at least 1.');
        }
        if (null !== $dayOfMonth && ($dayOfMonth < 1 || $dayOfMonth > 31)) {
            throw new \InvalidArgumentException('dayOfMonth must be between 1 and 31.');
        }
        $this->start = self::day($start);
        $this->end = null === $end ? null : self::day($end);
        if (null !== $this->end && $this->end < $this->start) {
            throw new \InvalidArgumentException('End date is before start date.');
        }
    }

    /** Meia-noite UTC do mesmo dia de calendário: torna as comparações independentes do fuso. */
    public static function day(\DateTimeImmutable $d): \DateTimeImmutable
    {
        return new \DateTimeImmutable($d->format('Y-m-d'), new \DateTimeZone('UTC'));
    }
}
