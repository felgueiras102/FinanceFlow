<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Transfer\CreateTransfer;
use App\Ledger\Application\Transfer\CreateTransferInput;
use App\Ledger\Application\Transfer\ReverseTransfer;
use App\Ledger\Application\Transfer\TransferFilter;
use App\Ledger\Application\Transfer\TransferOutput;
use App\Ledger\Application\Transfer\UpdateTransfer;
use App\Ledger\Application\Transfer\UpdateTransferInput;
use App\Ledger\Infrastructure\TransferRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/transfers')]
final class TransferController extends AbstractController
{
    #[Route('', methods: ['GET'], name: 'transfer_list')]
    public function list(
        #[CurrentUser] User $user,
        TransferRepository $transfers,
        #[MapQueryString(validationFailedStatusCode: 422)] TransferFilter $filter = new TransferFilter(),
    ): JsonResponse {
        $page = $transfers->search($user, $filter);

        return $this->json([
            'items' => array_map(TransferOutput::from(...), iterator_to_array($page, false)),
            'page' => $filter->page,
            'limit' => $filter->limit,
            'total' => \count($page),
        ]);
    }

    #[Route('', methods: ['POST'], name: 'transfer_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateTransferInput $in, CreateTransfer $create): JsonResponse
    {
        return $this->json(TransferOutput::from($create($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'transfer_show')]
    public function show(Uuid $id, #[CurrentUser] User $user, TransferRepository $transfers): JsonResponse
    {
        $transfer = $transfers->findOwned($id, $user) ?? throw new NotFoundHttpException('Transfer not found.');

        return $this->json(TransferOutput::from($transfer));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'transfer_update')]
    public function update(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] UpdateTransferInput $in, UpdateTransfer $update): JsonResponse
    {
        return $this->json(TransferOutput::from($update($user, $id, $in)));
    }

    #[Route('/{id}/reversal', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'transfer_reverse')]
    public function reverse(Uuid $id, #[CurrentUser] User $user, ReverseTransfer $reverse): JsonResponse
    {
        return $this->json(TransferOutput::from($reverse($user, $id)), 201);
    }
}
