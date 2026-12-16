<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http\Fixtures;

use App\Shared\Domain\Money\InvalidAmount;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

final class ProbeController
{
    #[Route('/_test/validation', methods: ['POST'])]
    public function __invoke(#[MapRequestPayload] ProbeInput $input): JsonResponse
    {
        return new JsonResponse(['name' => $input->name], 201);
    }

    #[Route('/_test/domain-error', methods: ['GET'])]
    public function domainError(): never
    {
        throw new InvalidAmount('Amount must be greater than zero.');
    }
}
