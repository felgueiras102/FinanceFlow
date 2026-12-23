<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Domain\User;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Exception\DisabledException;
use Symfony\Component\Security\Core\User\UserCheckerInterface;
use Symfony\Component\Security\Core\User\UserInterface;

/**
 * Só entra quem confirmou o email. A resposta é a mesma das credenciais erradas
 * (JsonLoginFailureHandler): se fosse outra, registar um email e tentar entrar mostrava se ele já
 * tinha conta.
 */
final class VerifiedEmailChecker implements UserCheckerInterface
{
    public function checkPreAuth(UserInterface $user): void
    {
    }

    public function checkPostAuth(UserInterface $user, ?TokenInterface $token = null): void
    {
        if ($user instanceof User && !$user->isEmailVerified()) {
            throw new DisabledException('Email not verified.');
        }
    }
}
