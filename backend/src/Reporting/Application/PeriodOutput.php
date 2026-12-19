<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\ReportPeriod;

/** Datas inclusivas, 'Y-m-d'. */
final readonly class PeriodOutput
{
    public function __construct(public string $from, public string $to)
    {
    }

    public static function from(ReportPeriod $p): self
    {
        return new self($p->from->format('Y-m-d'), $p->to->format('Y-m-d'));
    }
}
