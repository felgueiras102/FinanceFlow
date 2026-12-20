<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

/**
 * An exception with a stable, machine-readable reason. ProblemDetailsListener adds it to the
 * response as the "code" member, so that clients do not depend on the English "detail".
 */
interface HasProblemCode
{
    public function getProblemCode(): string;
}
