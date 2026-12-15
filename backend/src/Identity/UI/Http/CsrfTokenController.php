<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

final class CsrfTokenController
{
    public const TOKEN_ID = 'api';

    #[Route('/api/v1/auth/csrf', name: 'auth_csrf', methods: ['GET'])]
    public function __invoke(CsrfTokenManagerInterface $csrf): JsonResponse
    {
        $response = new JsonResponse(['token' => $csrf->getToken(self::TOKEN_ID)->getValue()]);
        $response->headers->set('Cache-Control', 'no-store');

        return $response;
    }
}
