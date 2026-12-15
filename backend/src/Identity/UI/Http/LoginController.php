<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class LoginController
{
    #[Route('/api/v1/auth/login', name: 'auth_login', methods: ['POST'])]
    public function __invoke(): never
    {
        // Só chega aqui se o pedido não for JSON (o json_login ignora-o).
        throw new BadRequestHttpException('Send a JSON body with "email" and "password".');
    }
}
