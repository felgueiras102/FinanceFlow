<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Domain\User;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class MeController
{
    #[Route('/api/v1/me', name: 'me_show', methods: ['GET'])]
    public function show(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse(['id' => (string) $user->getId(), 'email' => $user->getEmail()]);
    }
}
