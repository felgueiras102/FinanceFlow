<?php

declare(strict_types=1);

namespace App\Health\UI\Http;

use OpenApi\Attributes as OA;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

#[OA\Tag(name: 'Health')]
final class HealthController
{
    #[Route('/api/v1/health', name: 'health', methods: ['GET'])]
    #[OA\Response(
        response: 200,
        description: 'Service status',
        content: new OA\JsonContent(
            properties: [new OA\Property(property: 'status', type: 'string', example: 'ok')],
        ),
    )]
    public function __invoke(): JsonResponse
    {
        return new JsonResponse(['status' => 'ok']);
    }
}
