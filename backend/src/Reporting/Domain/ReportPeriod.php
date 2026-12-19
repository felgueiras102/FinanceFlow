<?php

declare(strict_types=1);

namespace App\Reporting\Domain;

/**
 * Intervalo de datas inclusivo (as transações têm uma DATE, sem hora nem fuso).
 *
 * O período anterior: se o período são meses completos, são os mesmos meses completos
 * imediatamente antes (dezembro → novembro, e não 31 out–30 nov); nos outros casos, o mesmo número de dias.
 */
final readonly class ReportPeriod
{
    public \DateTimeImmutable $from;
    public \DateTimeImmutable $to;

    public function __construct(\DateTimeImmutable $from, \DateTimeImmutable $to)
    {
        // só a data conta: sem isto, as horas mexiam no número de dias
        $from = $from->setTime(0, 0);
        $to = $to->setTime(0, 0);
        if ($to < $from) {
            throw new \InvalidArgumentException('to must be on or after from.');
        }
        $this->from = $from;
        $this->to = $to;
    }

    /** @param string $from 'Y-m-d', já validado */
    public static function fromStrings(string $from, string $to): self
    {
        return new self(self::parse($from), self::parse($to));
    }

    /** O mês de $today, do dia 1 ao último dia. */
    public static function monthOf(\DateTimeImmutable $today): self
    {
        return new self($today->modify('first day of this month'), $today->modify('last day of this month'));
    }

    public function days(): int
    {
        return (int) $this->from->diff($this->to)->days + 1;
    }

    public function previous(): self
    {
        if ($this->isWholeMonths()) {
            $months = ((int) $this->to->format('Y') - (int) $this->from->format('Y')) * 12
                + (int) $this->to->format('n') - (int) $this->from->format('n') + 1;

            // from é dia 1, por isso "-N months" nunca transborda para o mês seguinte
            return new self($this->from->modify("-{$months} months"), $this->from->modify('-1 day'));
        }
        $days = $this->days();

        return new self($this->from->modify("-{$days} days"), $this->from->modify('-1 day'));
    }

    public function isWholeMonths(): bool
    {
        return '1' === $this->from->format('j')
            && $this->to->format('Y-m-d') === $this->to->modify('last day of this month')->format('Y-m-d');
    }

    private static function parse(string $date): \DateTimeImmutable
    {
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if (false === $parsed || $parsed->format('Y-m-d') !== $date) {
            throw new \InvalidArgumentException(\sprintf('Invalid date "%s".', $date));
        }

        return $parsed;
    }
}
