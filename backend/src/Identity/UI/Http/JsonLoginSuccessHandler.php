<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\KnownDevice;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Http\Authentication\AuthenticationSuccessHandlerInterface;

final readonly class JsonLoginSuccessHandler implements AuthenticationSuccessHandlerInterface
{
    public function __construct(private KnownDevice $devices)
    {
    }

    public function onAuthenticationSuccess(Request $request, TokenInterface $token): JsonResponse
    {
        $user = $token->getUser();
        \assert($user instanceof User);

        $response = new JsonResponse(['id' => (string) $user->getId(), 'email' => $user->getEmail()]);
        // já conhecido: fica com o mesmo cookie, e com as tentativas que gastou
        if (null === $this->devices->id($request, $user->getEmail())) {
            $response->headers->setCookie($this->devices->cookie($user->getEmail(), $request->isSecure()));
        }

        return $response;
    }
}
