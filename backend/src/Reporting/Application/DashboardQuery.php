<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\ReportPeriod;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/** Parâmetros de GET /dashboard. Sem datas: o mês atual no fuso do utilizador. */
final readonly class DashboardQuery
{
    public function __construct(
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $from = null,
        #[Assert\NotBlank(allowNull: true), Assert\Date] public ?string $to = null,
    ) {
    }

    #[Assert\Callback]
    public function validatePeriod(ExecutionContextInterface $context): void
    {
        PeriodRules::validate($context, $this->from, $this->to, '+5 years', '5 years');
    }

    public function period(\DateTimeImmutable $today): ReportPeriod
    {
        return PeriodRules::resolve($this->from, $this->to, $today);
    }
}
