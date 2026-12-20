<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/** 409 with a "code" member in the Problem Details. */
final class CodedConflict extends ConflictHttpException implements HasProblemCode
{
    public function __construct(private readonly string $problemCode, string $message, ?\Throwable $previous = null)
    {
        parent::__construct($message, $previous);
    }

    public function getProblemCode(): string
    {
        return $this->problemCode;
    }
}
