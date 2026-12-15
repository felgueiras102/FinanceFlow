<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\TooManyLoginAttemptsAuthenticationException;
use Symfony\Component\Security\Http\Authentication\AuthenticationFailureHandlerInterface;

final class JsonLoginFailureHandler implements AuthenticationFailureHandlerInterface
{
    public function onAuthenticationFailure(Request $request, AuthenticationException $exception): JsonResponse
    {
        if ($exception instanceof TooManyLoginAttemptsAuthenticationException) {
            $minutes = $exception->getMessageData()['%minutes%'];
            $retryAfter = 60 * (\is_int($minutes) ? max(1, $minutes) : 1);

            return new JsonResponse([
                'type' => 'about:blank',
                'title' => 'Too Many Requests',
                'status' => 429,
                'detail' => 'Too many login attempts. Try again later.',
                'instance' => $request->getPathInfo(),
            ], 429, ['Content-Type' => 'application/problem+json', 'Retry-After' => (string) $retryAfter]);
        }

        // Mensagem genérica: não revela se o email existe nem qual dos campos está errado.
        return new JsonResponse([
            'type' => 'about:blank',
            'title' => 'Unauthorized',
            'status' => 401,
            'detail' => 'Invalid credentials.',
            'instance' => $request->getPathInfo(),
        ], 401, ['Content-Type' => 'application/problem+json']);
    }
}
