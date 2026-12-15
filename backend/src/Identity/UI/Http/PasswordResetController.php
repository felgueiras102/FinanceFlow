<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Audit\Application\AuditLogger;
use App\Identity\Application\ResetConfirmInput;
use App\Identity\Application\ResetRequestInput;
use App\Identity\Application\SessionRevoker;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Identity\Infrastructure\Mail\PasswordResetEmailSender;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Attribute\RateLimit;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use SymfonyCasts\Bundle\ResetPassword\Exception\ResetPasswordExceptionInterface;
use SymfonyCasts\Bundle\ResetPassword\ResetPasswordHelperInterface;

final readonly class PasswordResetController
{
    /** @param ResetPasswordHelperInterface<User> $resetHelper */
    public function __construct(
        private UserRepository $users,
        private ResetPasswordHelperInterface $resetHelper,
    ) {
    }

    // Responde sempre 202, para não revelar se a conta existe.
    #[Route('/api/v1/auth/password-reset/request', name: 'auth_password_reset_request', methods: ['POST'])]
    #[RateLimit('password_reset')]
    public function request(
        #[MapRequestPayload] ResetRequestInput $in,
        PasswordResetEmailSender $sender,
        LoggerInterface $logger,
    ): JsonResponse {
        $response = new JsonResponse(null, 202);
        $user = $this->users->findOneByEmail($in->email);
        if (null === $user) {
            return $response;
        }

        try {
            $token = $this->resetHelper->generateResetToken($user)->getToken();
        } catch (ResetPasswordExceptionInterface) {
            return $response;   // pedido repetido dentro do throttle_limit
        }

        try {
            $sender->send($user, $token);
        } catch (TransportExceptionInterface $e) {
            // Sem email o token não serve: é removido para o throttle_limit não bloquear nova tentativa.
            $this->resetHelper->removeResetRequest($token);
            $logger->error('Password reset email could not be sent.', ['userId' => (string) $user->getId(), 'exception' => $e]);
        }

        return $response;
    }

    #[Route('/api/v1/auth/password-reset/confirm', name: 'auth_password_reset_confirm', methods: ['POST'])]
    #[RateLimit('password_reset')]
    public function confirm(
        #[MapRequestPayload] ResetConfirmInput $in,
        UserPasswordHasherInterface $hasher,
        SessionRevoker $sessions,
        AuditLogger $audit,
    ): JsonResponse {
        try {
            $user = $this->resetHelper->validateTokenAndFetchUser($in->token);
            $this->resetHelper->removeResetRequest($in->token);   // uso único; remove todos os pedidos do utilizador
        } catch (ResetPasswordExceptionInterface $e) {
            throw new BadRequestHttpException('Invalid or expired token.', $e);
        }

        $user->setPasswordHash($hasher->hashPassword($user, $in->password));
        $audit->record($user, 'password.changed', 'user', $user->getId());
        $this->users->save($user);
        $sessions->revokeAllFor($user);

        return new JsonResponse(null, 204);
    }
}
