<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Application\RegisterInput;
use App\Identity\Application\RegisterUser;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Attribute\RateLimit;
use Symfony\Component\Routing\Attribute\Route;

final class RegisterController
{
    #[Route('/api/v1/auth/register', name: 'auth_register', methods: ['POST'])]
    #[RateLimit('register')]
    public function __invoke(#[MapRequestPayload] RegisterInput $in, RegisterUser $register, Security $security): JsonResponse
    {
        $user = $register($in);
        // entra logo: o email confirmado só é preciso para importar e exportar
        $security->login($user, 'json_login', 'api');

        return new JsonResponse(['id' => (string) $user->getId(), 'email' => $user->getEmail()], 201);
    }
}
