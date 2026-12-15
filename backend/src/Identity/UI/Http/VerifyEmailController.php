<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Identity\Infrastructure\Mail\VerificationEmailSender;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;
use Symfony\Component\Uid\Uuid;
use SymfonyCasts\Bundle\VerifyEmail\Exception\VerifyEmailExceptionInterface;
use SymfonyCasts\Bundle\VerifyEmail\VerifyEmailHelperInterface;

final readonly class VerifyEmailController
{
    // Igual para link malformado, adulterado ou expirado e para conta inexistente: não revela que contas existem.
    private const INVALID_LINK = 'Invalid or expired verification link.';

    public function __construct(
        private VerifyEmailHelperInterface $verifyEmailHelper,
        private UrlGeneratorInterface $urlGenerator,
        private UserRepository $users,
    ) {
    }

    #[Route('/api/v1/auth/verify-email', name: 'api_verify_email', methods: ['POST'])]
    public function verify(Request $request): JsonResponse
    {
        $query = $request->getPayload()->getString('query');
        parse_str($query, $params);
        $id = $params['id'] ?? null;
        if (!\is_string($id) || !Uuid::isValid($id)) {
            throw new BadRequestHttpException(self::INVALID_LINK);
        }

        try {
            $user = $this->users->get(Uuid::fromString($id));
            // A assinatura cobre o URL completo da rota da API, por isso é reconstruído aqui.
            $url = $this->urlGenerator->generate('api_verify_email', [], UrlGeneratorInterface::ABSOLUTE_URL);
            $this->verifyEmailHelper->validateEmailConfirmationFromRequest(
                Request::create($url.'?'.$query),
                (string) $user->getId(),
                $user->getEmail(),
            );
        } catch (\DomainException|VerifyEmailExceptionInterface $e) {
            throw new BadRequestHttpException(self::INVALID_LINK, $e);
        }

        $user->markEmailVerified(new \DateTimeImmutable());
        $this->users->save($user);

        return new JsonResponse(null, 204);
    }

    // O access_control deixa /api/v1/auth público, por isso o login é exigido aqui.
    #[Route('/api/v1/auth/verify-email/resend', name: 'api_verify_email_resend', methods: ['POST'])]
    #[IsGranted('IS_AUTHENTICATED')]
    public function resend(
        #[CurrentUser] User $user,
        RateLimiterFactoryInterface $verifyEmailResendLimiter,
        VerificationEmailSender $sender,
    ): JsonResponse {
        if ($user->isEmailVerified()) {
            return new JsonResponse(null, 204);
        }

        $limit = $verifyEmailResendLimiter->create((string) $user->getId())->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()), 'Too many verification emails requested.');
        }
        $sender->send($user);

        return new JsonResponse(null, 202);
    }
}
