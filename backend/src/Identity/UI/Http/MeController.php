<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Application\HasTransactionsQuery;
use App\Identity\Application\UpdateMeInput;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final readonly class MeController
{
    public function __construct(
        private UserRepository $users,
        private HasTransactionsQuery $hasTransactions,
    ) {
    }

    #[Route('/api/v1/me', name: 'me_show', methods: ['GET'])]
    public function show(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse(MeOutput::from($user));
    }

    #[Route('/api/v1/me', name: 'me_update', methods: ['PATCH'])]
    public function update(#[CurrentUser] User $user, #[MapRequestPayload] UpdateMeInput $in): JsonResponse
    {
        if (null !== $in->baseCurrency && strtoupper($in->baseCurrency) !== $user->getBaseCurrency()
            && $this->hasTransactions->forUser($user)) {
            throw new UnprocessableEntityHttpException('Base currency cannot change after transactions exist.');
        }

        $user->updatePreferences($in->timezone, $in->locale, $in->baseCurrency);
        $this->users->save($user);

        return new JsonResponse(MeOutput::from($user));
    }
}
