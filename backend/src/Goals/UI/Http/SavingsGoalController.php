<?php

declare(strict_types=1);

namespace App\Goals\UI\Http;

use App\Goals\Application\ContributeInput;
use App\Goals\Application\ContributeToGoal;
use App\Goals\Application\CreateSavingsGoal;
use App\Goals\Application\CreateSavingsGoalInput;
use App\Goals\Application\SavingsGoalDetailOutput;
use App\Goals\Application\SavingsGoalOutput;
use App\Goals\Application\UpdateSavingsGoalInput;
use App\Goals\Domain\GoalNotActive;
use App\Goals\Domain\SavingsGoal;
use App\Goals\Infrastructure\SavingsGoalRepository;
use App\Identity\Domain\User;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/savings-goals')]
final class SavingsGoalController extends AbstractController
{
    public function __construct(private SavingsGoalRepository $goals, private EntityManagerInterface $em)
    {
    }

    /** Sem os cancelados; ?includeCancelled=true inclui-os. Por ordem de criação. */
    #[Route('', methods: ['GET'], name: 'savings_goal_list')]
    public function list(#[CurrentUser] User $user, #[MapQueryParameter(validationFailedStatusCode: 422)] bool $includeCancelled = false): JsonResponse
    {
        return $this->json(array_map(SavingsGoalOutput::from(...), $this->goals->listFor($user, $includeCancelled)));
    }

    #[Route('', methods: ['POST'], name: 'savings_goal_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateSavingsGoalInput $in, CreateSavingsGoal $create): JsonResponse
    {
        return $this->json(SavingsGoalDetailOutput::from($create($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'savings_goal_show')]
    public function show(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json(SavingsGoalDetailOutput::from($this->get($id, $user)));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'savings_goal_update')]
    public function update(Uuid $id, Request $request, #[CurrentUser] User $user, #[MapRequestPayload] UpdateSavingsGoalInput $in): JsonResponse
    {
        // Connection::transactional, como no ContributeToGoal: um 404 ou 409 não pode fechar o EntityManager
        $goal = $this->em->getConnection()->transactional(function () use ($id, $request, $user, $in): SavingsGoal {
            // sem o bloqueio, uma contribuição ao mesmo tempo deixava o estado calculado com o total antigo
            $goal = $this->goals->findOwnedForUpdate($id, $user) ?? throw new NotFoundHttpException('Savings goal not found.');
            $this->applyChanges($goal, $request, $in);
            $this->em->flush();

            return $goal;
        });

        return $this->json(SavingsGoalDetailOutput::from($goal));
    }

    private function applyChanges(SavingsGoal $goal, Request $request, UpdateSavingsGoalInput $in): void
    {
        // valida o montante antes de mexer no objetivo: se alguma regra falhar, nada é alterado
        $target = null === $in->targetAmount ? null : MoneyFactory::fromInput($in->targetAmount, $goal->getCurrency());

        try {
            if (null !== $in->name) {
                $goal->rename($in->name);
            }
            if (null !== $target) {
                $goal->changeTarget($target);
            }
            // "targetDate" ausente não mexe na data; "targetDate": null tira-a. O DTO não distingue os dois.
            if ($request->getPayload()->has('targetDate')) {
                $goal->changeTargetDate(null === $in->targetDate ? null : new \DateTimeImmutable($in->targetDate));
            }
        } catch (GoalNotActive $e) {
            throw new ConflictHttpException($e->getMessage(), $e);
        }
    }

    /** Cancela (idempotente). O objetivo e as contribuições ficam no histórico; o dinheiro reservado é libertado. */
    #[Route('/{id}', methods: ['DELETE'], requirements: ['id' => Requirement::UUID], name: 'savings_goal_cancel')]
    public function cancel(Uuid $id, #[CurrentUser] User $user): Response
    {
        $this->get($id, $user)->cancel();
        $this->em->flush();

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** 201 com o objetivo atualizado; 409 se o objetivo já não está ACTIVE. */
    #[Route('/{id}/contributions', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'savings_goal_contribute')]
    public function contribute(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] ContributeInput $in, ContributeToGoal $contribute): JsonResponse
    {
        return $this->json(SavingsGoalDetailOutput::from($contribute($user, $id, $in)), 201);
    }

    private function get(Uuid $id, User $user): SavingsGoal
    {
        return $this->goals->findOwnedWithContributions($id, $user) ?? throw new NotFoundHttpException('Savings goal not found.');
    }
}
