<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\ReportPeriod;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/** Regras comuns aos parâmetros ?from=&to= do dashboard e dos relatórios. */
final class PeriodRules
{
    /** O período anterior também se calcula: nos anos 1 a 5 ficava antes de Cristo, e a query falhava. */
    private const string EARLIEST = '1900-01-01';

    /**
     * Os dois juntos ou nenhum, from <= to e no máximo $maxSpan (ex.: "+5 years": to tem de ser antes de from + 5 anos).
     * Os formatos inválidos ficam para o Assert\Date.
     */
    public static function validate(ExecutionContextInterface $context, ?string $from, ?string $to, string $maxSpan, string $maxSpanLabel): void
    {
        if ((null === $from) !== (null === $to)) {
            $context->buildViolation('Send both from and to, or neither.')->atPath(null === $from ? 'from' : 'to')->addViolation();

            return;
        }
        $fromDate = null === $from ? false : \DateTimeImmutable::createFromFormat('!Y-m-d', $from);
        $toDate = null === $to ? false : \DateTimeImmutable::createFromFormat('!Y-m-d', $to);
        if (false === $fromDate || false === $toDate || $fromDate->format('Y-m-d') !== $from || $toDate->format('Y-m-d') !== $to) {
            return;
        }
        if ($from < self::EARLIEST) {   // 'Y-m-d' compara bem como string
            $context->buildViolation(\sprintf('from must be on or after %s.', self::EARLIEST))->atPath('from')->addViolation();
        } elseif ($fromDate > $toDate) {
            $context->buildViolation('from must be on or before to.')->atPath('to')->addViolation();
        } elseif ($toDate >= $fromDate->modify($maxSpan)) {
            $context->buildViolation(\sprintf('The period cannot be longer than %s.', $maxSpanLabel))->atPath('to')->addViolation();
        }
    }

    /** Sem datas: o mês atual no fuso do utilizador ($today vem do UserClock). */
    public static function resolve(?string $from, ?string $to, \DateTimeImmutable $today): ReportPeriod
    {
        return null === $from || null === $to ? ReportPeriod::monthOf($today) : ReportPeriod::fromStrings($from, $to);
    }
}
