<?php

declare(strict_types=1);

namespace App\Reporting\UI\Http;

use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Reporting\Application\ReportQuery;
use App\Reporting\Application\ReportService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Relatórios: só INCOME/EXPENSE confirmadas e não compensatórias (sem transferências nem estornos).
 * ?from=&to= (os dois ou nenhum); sem eles, o mês atual no fuso do utilizador.
 */
#[Route('/api/v1/reports')]
final class ReportController extends AbstractController
{
    public function __construct(private ReportService $reports, private UserClock $clock)
    {
    }

    /** Receitas, despesas e net do período, comparados com o período anterior. */
    #[Route('/summary', methods: ['GET'], name: 'report_summary')]
    public function summary(
        #[CurrentUser] User $user,
        #[MapQueryString(validationFailedStatusCode: 422)] ReportQuery $query = new ReportQuery(),
    ): JsonResponse {
        return $this->json($this->reports->summary($user, $query->period($this->clock->today($user))));
    }

    /** ?granularity=month|week (por defeito month). Máximo de 5 anos, ou 1 ano por semanas. */
    #[Route('/cashflow', methods: ['GET'], name: 'report_cashflow')]
    public function cashflow(
        #[CurrentUser] User $user,
        #[MapQueryString(validationFailedStatusCode: 422)] ReportQuery $query = new ReportQuery(),
    ): JsonResponse {
        $granularity = 'week' === $query->granularity ? 'week' : 'month';   // já validado; assim o PHPStan conhece o tipo

        return $this->json($this->reports->cashflow($user, $query->period($this->clock->today($user)), $granularity));
    }

    /**
     * ?type=EXPENSE|INCOME (por defeito EXPENSE). Totais por categoria; cada mãe inclui as subcategorias.
     * percent é a parte do total geral, com 1 casa.
     */
    #[Route('/categories', methods: ['GET'], name: 'report_categories')]
    public function categories(
        #[CurrentUser] User $user,
        #[MapQueryString(validationFailedStatusCode: 422)] ReportQuery $query = new ReportQuery(),
    ): JsonResponse {
        $type = 'INCOME' === $query->type ? 'INCOME' : 'EXPENSE';   // já validado; assim o PHPStan conhece o tipo

        return $this->json($this->reports->categories($user, $query->period($this->clock->today($user)), $type));
    }
}
