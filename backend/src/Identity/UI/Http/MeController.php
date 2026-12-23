<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Audit\Application\AuditLogger;
use App\Identity\Application\HasFinancialDataQuery;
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
        private HasFinancialDataQuery $hasFinancialData,
        private AuditLogger $audit,
    ) {
    }

    #[Route('/api/v1/me', name: 'me_show', methods: ['GET'])]
    public function show(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse(MeOutput::from($user, !$this->hasFinancialData->forUser($user)));
    }

    #[Route('/api/v1/me', name: 'me_update', methods: ['PATCH'])]
    public function update(#[CurrentUser] User $user, #[MapRequestPayload] UpdateMeInput $in): JsonResponse
    {
        if (null !== $in->baseCurrency && strtoupper($in->baseCurrency) !== $user->getBaseCurrency()
            && $this->hasFinancialData->forUser($user)) {
            throw new UnprocessableEntityHttpException('Base currency cannot change after accounts, budgets or goals exist.');
        }

        $before = self::preferences($user);
        $user->updatePreferences($in->timezone, $in->locale, $in->baseCurrency);
        if (null !== $in->name) {
            $user->rename($in->name);
        }

        $changes = [];
        foreach (self::preferences($user) as $field => $value) {
            if ($before[$field] !== $value) {
                $changes[$field] = ['from' => $before[$field], 'to' => $value];
            }
        }
        if ([] !== $changes) {
            $this->audit->record($user, 'profile.updated', 'user', $user->getId(), $changes);
        }
        $this->users->save($user);

        return new JsonResponse(MeOutput::from($user, !$this->hasFinancialData->forUser($user)));
    }

    /** @return array{name: ?string, timezone: string, locale: string, baseCurrency: string} */
    private static function preferences(User $user): array
    {
        return ['name' => $user->getName(), 'timezone' => $user->getTimezone(), 'locale' => $user->getLocale(), 'baseCurrency' => $user->getBaseCurrency()];
    }
}
