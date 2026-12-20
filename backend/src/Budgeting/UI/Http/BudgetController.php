<?php

declare(strict_types=1);

namespace App\Budgeting\UI\Http;

use App\Budgeting\Application\BudgetOverview;
use App\Budgeting\Application\CreateBudget;
use App\Budgeting\Application\CreateBudgetInput;
use App\Budgeting\Application\UpdateBudgetInput;
use App\Budgeting\Domain\Budget;
use App\Budgeting\Infrastructure\BudgetRepository;
use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/budgets')]
final class BudgetController extends AbstractController
{
    public function __construct(
        private BudgetRepository $budgets,
        private BudgetOverview $overview,
        private EntityManagerInterface $em,
    ) {
    }

    /** ?month=YYYY-MM; sem ele, o mês atual no fuso do utilizador. */
    #[Route('', methods: ['GET'], name: 'budget_list')]
    public function list(#[CurrentUser] User $user, UserClock $clock, #[MapQueryParameter] ?string $month = null): JsonResponse
    {
        if (null === $month || '' === $month) {
            $start = Budget::monthStart($clock->today($user));
        } elseif (1 === preg_match(CreateBudgetInput::MONTH_PATTERN, $month)) {
            $start = \DateTimeImmutable::createFromFormat('!Y-m', $month) ?: throw new \LogicException('Invalid month.');
        } else {
            throw new UnprocessableEntityHttpException('month must use the YYYY-MM format.');
        }

        return $this->json($this->overview->forMonth($user, $start));
    }

    #[Route('', methods: ['POST'], name: 'budget_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateBudgetInput $in, CreateBudget $create): JsonResponse
    {
        return $this->json($this->overview->forBudget($user, $create($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'budget_show')]
    public function show(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->overview->forBudget($user, $this->get($id, $user)));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'budget_update')]
    public function update(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] UpdateBudgetInput $in): JsonResponse
    {
        $budget = $this->get($id, $user);
        // a moeda do orçamento mantém-se, mesmo que a moeda base do utilizador tenha mudado
        $budget->changeLimit(MoneyFactory::fromInput($in->limit, $budget->getCurrency()));
        $this->em->flush();

        return $this->json($this->overview->forBudget($user, $budget));
    }

    #[Route('/{id}', methods: ['DELETE'], requirements: ['id' => Requirement::UUID], name: 'budget_delete')]
    public function delete(Uuid $id, #[CurrentUser] User $user): Response
    {
        // um orçamento é configuração, não um registo contabilístico: pode apagar-se
        $this->em->remove($this->get($id, $user));
        $this->em->flush();

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    private function get(Uuid $id, User $user): Budget
    {
        return $this->budgets->findOwned($id, $user) ?? throw new NotFoundHttpException('Budget not found.');
    }
}
