<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Application\RegisterInput;
use App\Identity\Application\RegisterUser;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Attribute\RateLimit;
use Symfony\Component\Routing\Attribute\Route;

final class RegisterController
{
    #[Route('/api/v1/auth/register', name: 'auth_register', methods: ['POST'])]
    #[RateLimit('register')]
    // só JSON: não exige token CSRF, e um formulário noutro site não consegue enviar JSON
    public function __invoke(#[MapRequestPayload(acceptFormat: 'json')] RegisterInput $in, RegisterUser $register): JsonResponse
    {
        $register($in);

        // sempre igual, exista ou não a conta; entra-se depois de abrir o link do email
        return new JsonResponse(null, 202);
    }
}
