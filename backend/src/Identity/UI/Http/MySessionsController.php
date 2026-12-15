<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Application\SessionRevoker;
use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use App\Identity\Infrastructure\Doctrine\DoctrineUserSessionRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

final readonly class MySessionsController
{
    public function __construct(
        private DoctrineUserSessionRepository $sessions,
        private SessionRevoker $revoker,
    ) {
    }

    #[Route('/api/v1/me/sessions', name: 'me_sessions_list', methods: ['GET'])]
    public function list(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        $current = $request->getSession()->getId();

        return new JsonResponse(array_map(static fn (UserSession $session): array => [
            'id' => (string) $session->getId(),
            'createdAt' => $session->getCreatedAt()->format(\DATE_ATOM),
            'lastSeenAt' => $session->getLastSeenAt()->format(\DATE_ATOM),
            'userAgent' => $session->getUserAgent(),
            'current' => $session->getSessionId() === $current,
        ], $this->sessions->findActiveFor($user)));
    }

    #[Route('/api/v1/me/sessions/{id}', name: 'me_sessions_delete', methods: ['DELETE'])]
    public function delete(#[CurrentUser] User $user, Uuid $id): JsonResponse
    {
        $this->revoker->revoke($user, $id);

        return new JsonResponse(null, 204);
    }
}
