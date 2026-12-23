<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\ReportPeriod;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/** Parâmetros de GET /reports/*. Sem datas: o mês atual no fuso do utilizador. */
final readonly class ReportQuery
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $from = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $to = null,
        // só o /reports/cashflow a usa
        #[Assert\Choice(choices: ['month', 'week'])] public string $granularity = 'month',
        // só o /reports/categories a usa
        #[Assert\Choice(choices: ['INCOME', 'EXPENSE'])] public string $type = 'EXPENSE',
    ) {
    }

    #[Assert\Callback]
    public function validatePeriod(ExecutionContextInterface $context): void
    {
        // uma série semanal de 5 anos teria 260 pontos
        if ('week' === $this->granularity) {
            PeriodRules::validate($context, $this->from, $this->to, '+1 year', '1 year');
        } else {
            PeriodRules::validate($context, $this->from, $this->to, '+5 years', '5 years');
        }
    }

    public function period(\DateTimeImmutable $today): ReportPeriod
    {
        return PeriodRules::resolve($this->from, $this->to, $today);
    }
}
