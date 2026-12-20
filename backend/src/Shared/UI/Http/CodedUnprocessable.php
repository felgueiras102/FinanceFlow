<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

/** 422 with a "code" member in the Problem Details. */
class CodedUnprocessable extends UnprocessableEntityHttpException implements HasProblemCode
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
