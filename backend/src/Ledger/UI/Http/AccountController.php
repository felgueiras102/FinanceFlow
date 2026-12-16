<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Account\AccountOutput;
use App\Ledger\Application\Account\CreateAccount;
use App\Ledger\Application\Account\CreateAccountInput;
use App\Ledger\Application\Account\UpdateAccountInput;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Infrastructure\AccountRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/accounts')]
final class AccountController extends AbstractController
{
    public function __construct(private AccountRepository $accounts, private EntityManagerInterface $em)
    {
    }

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] User $user, #[MapQueryParameter] bool $includeArchived = false): JsonResponse
    {
        return $this->json(array_map(AccountOutput::from(...), $this->accounts->listFor($user, $includeArchived)));
    }

    #[Route('', methods: ['POST'])]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateAccountInput $in, CreateAccount $create): JsonResponse
    {
        return $this->json(AccountOutput::from($create($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID])]
    public function show(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json(AccountOutput::from($this->get($id, $user)));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID])]
    public function update(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] UpdateAccountInput $in): JsonResponse
    {
        $account = $this->get($id, $user);
        if (null !== $in->name) {
            $account->rename($in->name);
        }
        if (null !== $in->type) {
            $account->changeType(AccountType::from($in->type));
        }
        $this->em->flush();

        return $this->json(AccountOutput::from($account));
    }

    #[Route('/{id}/archive', methods: ['POST'], requirements: ['id' => Requirement::UUID])]
    public function archive(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        $this->get($id, $user)->archive();
        $this->em->flush();

        return new JsonResponse(null, 204);
    }

    private function get(Uuid $id, User $user): Account
    {
        $account = $this->accounts->findOwned($id, $user);

        return $account instanceof Account ? $account : throw new NotFoundHttpException('Account not found.');
    }
}
