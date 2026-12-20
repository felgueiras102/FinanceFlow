<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Ledger\Application\Recurrence\CreateRecurrenceRule;
use App\Ledger\Application\Recurrence\CreateRecurrenceRuleInput;
use App\Ledger\Application\Recurrence\RecurrenceRuleOutput;
use App\Ledger\Application\Recurrence\UpdateRecurrenceRuleInput;
use App\Ledger\Domain\Recurrence\InvalidRecurrenceTransition;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Recurrence\RecurrenceStatus;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Ledger\Infrastructure\RecurrenceRuleRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/recurrence-rules')]
final class RecurrenceRuleController extends AbstractController
{
    public function __construct(private RecurrenceRuleRepository $rules, private EntityManagerInterface $em)
    {
    }

    /** ?status=ACTIVE|PAUSED|ENDED; ordenada pela próxima ocorrência. */
    #[Route('', methods: ['GET'], name: 'recurrence_rule_list')]
    public function list(#[CurrentUser] User $user, #[MapQueryParameter] ?string $status = null): JsonResponse
    {
        $filter = null;
        if (null !== $status && '' !== $status) {
            $filter = RecurrenceStatus::tryFrom($status)
                ?? throw new UnprocessableEntityHttpException('status must be one of ACTIVE, PAUSED, ENDED.');
        }

        return $this->json(array_map(RecurrenceRuleOutput::from(...), $this->rules->listFor($user, $filter)));
    }

    #[Route('', methods: ['POST'], name: 'recurrence_rule_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateRecurrenceRuleInput $in, CreateRecurrenceRule $create): JsonResponse
    {
        return $this->json(RecurrenceRuleOutput::from($create($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'recurrence_rule_show')]
    public function show(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json(RecurrenceRuleOutput::from($this->get($id, $user)));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'recurrence_rule_update')]
    public function update(Uuid $id, Request $request, #[CurrentUser] User $user, #[MapRequestPayload] UpdateRecurrenceRuleInput $in,
        CategoryRepository $categories): JsonResponse
    {
        $rule = $this->get($id, $user);
        // valida tudo antes de mexer na regra: se alguma regra falhar, nada é alterado
        $category = null === $in->categoryId ? null
            : ($categories->findOwned(Uuid::fromString($in->categoryId), $user) ?? throw new NotFoundHttpException('Category not found.'));
        $amount = null === $in->amount ? null : MoneyFactory::fromInput($in->amount, $rule->getAccount()->getCurrency());

        if (null !== $category) {
            $rule->changeCategory($category);
        }
        if (null !== $amount) {
            $rule->changeAmount($amount);
        }
        if (null !== $in->description) {
            $rule->changeDescription($in->description);
        }
        // "endDate" ausente não mexe no fim; "endDate": null tira-o. O DTO não distingue os dois.
        if ($request->getPayload()->has('endDate')) {
            $rule->changeEndDate(null === $in->endDate ? null : new \DateTimeImmutable($in->endDate));
        }
        $this->em->flush();

        return $this->json(RecurrenceRuleOutput::from($rule));
    }

    #[Route('/{id}/pause', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'recurrence_rule_pause')]
    public function pause(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        $rule = $this->get($id, $user);
        $this->transition(static fn () => $rule->pause());

        return $this->json(RecurrenceRuleOutput::from($rule));
    }

    #[Route('/{id}/resume', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'recurrence_rule_resume')]
    public function resume(Uuid $id, #[CurrentUser] User $user, UserClock $clock, OccurrenceCalculator $calc): JsonResponse
    {
        $rule = $this->get($id, $user);
        $this->transition(static fn () => $rule->resume($clock->today($user), $calc));

        return $this->json(RecurrenceRuleOutput::from($rule));
    }

    /** @param callable(): void $change */
    private function transition(callable $change): void
    {
        try {
            $change();
        } catch (InvalidRecurrenceTransition $e) {
            throw new ConflictHttpException($e->getMessage(), $e);
        }
        $this->em->flush();
    }

    private function get(Uuid $id, User $user): RecurrenceRule
    {
        return $this->rules->findOwned($id, $user) ?? throw new NotFoundHttpException('Recurrence rule not found.');
    }
}
