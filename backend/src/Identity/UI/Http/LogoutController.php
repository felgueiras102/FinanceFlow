<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\Routing\Attribute\Route;

/** A firewall termina a sessão antes de chegar aqui. A rota existe para o logout só aceitar POST (405 nos outros). */
final class LogoutController
{
    #[Route('/api/v1/auth/logout', name: 'auth_logout', methods: ['POST'])]
    public function __invoke(): never
    {
        throw new \LogicException('The firewall handles the logout.');
    }
}
