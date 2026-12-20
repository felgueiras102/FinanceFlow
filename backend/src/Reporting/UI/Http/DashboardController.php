<?php

declare(strict_types=1);

namespace App\Reporting\UI\Http;

use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Reporting\Application\DashboardQuery;
use App\Reporting\Application\DashboardService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class DashboardController extends AbstractController
{
    /** ?from=YYYY-MM-DD&to=YYYY-MM-DD (os dois ou nenhum); sem eles, o mês atual no fuso do utilizador. */
    #[Route('/api/v1/dashboard', methods: ['GET'], name: 'dashboard')]
    public function __invoke(
        #[CurrentUser] User $user,
        UserClock $clock,
        DashboardService $dashboard,
        #[MapQueryString(validationFailedStatusCode: 422)] DashboardQuery $query = new DashboardQuery(),
    ): JsonResponse {
        $today = $clock->today($user);

        return $this->json($dashboard->build($user, $query->period($today), $today));
    }
}
