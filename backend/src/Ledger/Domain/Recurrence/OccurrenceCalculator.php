<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

/**
 * Calcula as datas das ocorrências de um Schedule. Lógica pura: sem base de dados, serviços nem relógio.
 *
 * Cada ocorrência calcula-se a partir do início (n-ésima), nunca somando à anterior: assim, uma regra
 * mensal ao dia 31 dá 31 jan, 28 fev, 31 mar, em vez de derivar para o dia 28.
 */
final class OccurrenceCalculator
{
    /** n-ésima ocorrência (0 = primeira) ou null se passar do fim. */
    public function nth(Schedule $s, int $n): ?\DateTimeImmutable
    {
        if ($n < 0) {
            throw new \InvalidArgumentException('n must be >= 0.');
        }
        $date = match ($s->frequency) {
            Frequency::DAILY => $s->start->modify('+'.($n * $s->interval).' days'),
            Frequency::WEEKLY => $s->start->modify('+'.($n * $s->interval * 7).' days'),
            Frequency::MONTHLY => $this->calendar($s, $n, 1),
            Frequency::YEARLY => $this->calendar($s, $n, 12),
        };

        return (null !== $s->end && $date > $s->end) ? null : $date;
    }

    /** Primeira ocorrência no próprio dia ou depois; null se a regra já terminou. */
    public function firstOnOrAfter(Schedule $s, \DateTimeImmutable $date): ?\DateTimeImmutable
    {
        $n = $this->firstIndexOnOrAfter($s, Schedule::day($date));

        return null === $n ? null : $this->nth($s, $n);
    }

    /** Primeira ocorrência estritamente depois de $after. */
    public function next(Schedule $s, \DateTimeImmutable $after): ?\DateTimeImmutable
    {
        return $this->firstOnOrAfter($s, Schedule::day($after)->modify('+1 day'));
    }

    /** @return list<\DateTimeImmutable> ocorrências entre $from e $to, inclusive */
    public function between(Schedule $s, \DateTimeImmutable $from, \DateTimeImmutable $to): array
    {
        $to = Schedule::day($to);
        $out = [];
        $n = $this->firstIndexOnOrAfter($s, Schedule::day($from));
        while (null !== $n && null !== ($d = $this->nth($s, $n)) && $d <= $to) {
            $out[] = $d;
            ++$n;
        }

        return $out;
    }

    private function firstIndexOnOrAfter(Schedule $s, \DateTimeImmutable $date): ?int
    {
        $n = max(0, $this->estimateIndex($s, $date) - 1);   // a estimativa nunca fica mais de 1 à frente do índice certo
        while (null !== ($d = $this->nth($s, $n))) {
            if ($d >= $date) {
                return $n;
            }
            ++$n;
        }

        return null;
    }

    private function estimateIndex(Schedule $s, \DateTimeImmutable $date): int
    {
        if ($date <= $s->start) {
            return 0;
        }
        $days = (int) $s->start->diff($date)->days;
        $months = ((int) $date->format('Y') - (int) $s->start->format('Y')) * 12
            + (int) $date->format('n') - (int) $s->start->format('n');

        return match ($s->frequency) {
            Frequency::DAILY => intdiv($days, $s->interval),
            Frequency::WEEKLY => intdiv($days, 7 * $s->interval),
            Frequency::MONTHLY => intdiv($months, $s->interval),
            Frequency::YEARLY => intdiv($months, 12 * $s->interval),
        };
    }

    /** Mensal ($unit = 1) ou anual ($unit = 12), sempre a partir do mês de início. */
    private function calendar(Schedule $s, int $n, int $unit): \DateTimeImmutable
    {
        $shift = $this->monthAt($s, 0) < $s->start ? $unit : 0;   // o dia pedido já passou no mês de início

        return $this->monthAt($s, $shift + $n * $unit * $s->interval);
    }

    /** O dia da regra no mês de início + $monthsToAdd; um dia que o mês não tem passa a ser o último. */
    private function monthAt(Schedule $s, int $monthsToAdd): \DateTimeImmutable
    {
        // partir do dia 1 evita o transbordo do modify (31 jan + 1 mês = 3 mar)
        $first = $s->start->modify('first day of this month')->modify("+{$monthsToAdd} months");
        $day = min($s->dayOfMonth ?? (int) $s->start->format('j'), (int) $first->format('t'));

        return $first->setDate((int) $first->format('Y'), (int) $first->format('n'), $day);
    }
}
