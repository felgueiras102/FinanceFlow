<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Transaction\CreateTransactionInput;
use App\Ledger\Application\Transaction\RecordTransaction;
use App\Ledger\Application\Transaction\ReverseTransaction;
use App\Ledger\Application\Transaction\TransactionFilter;
use App\Ledger\Application\Transaction\TransactionOutput;
use App\Ledger\Application\Transaction\UpdateTransaction;
use App\Ledger\Application\Transaction\UpdateTransactionInput;
use App\Ledger\Infrastructure\TransactionRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/transactions')]
final class TransactionController extends AbstractController
{
    #[Route('', methods: ['GET'], name: 'transaction_list')]
    public function list(
        #[CurrentUser] User $user,
        TransactionRepository $transactions,
        #[MapQueryString(validationFailedStatusCode: 422)] TransactionFilter $filter = new TransactionFilter(),
    ): JsonResponse {
        $page = $transactions->search($user, $filter);

        return $this->json([
            'items' => array_map(TransactionOutput::from(...), iterator_to_array($page, false)),
            'page' => $filter->page,
            'limit' => $filter->limit,
            'total' => \count($page),
            // entradas − saídas de todas as páginas: o "saldo do período" do cabeçalho
            'net' => $transactions->netOf($user, $filter),
        ]);
    }

    #[Route('', methods: ['POST'], name: 'transaction_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateTransactionInput $in, RecordTransaction $record): JsonResponse
    {
        return $this->json(TransactionOutput::from($record($user, $in)), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'transaction_show')]
    public function show(Uuid $id, #[CurrentUser] User $user, TransactionRepository $transactions): JsonResponse
    {
        $transaction = $transactions->findOwned($id, $user) ?? throw new NotFoundHttpException('Transaction not found.');

        return $this->json(TransactionOutput::from($transaction));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'transaction_update')]
    public function update(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] UpdateTransactionInput $in, UpdateTransaction $update): JsonResponse
    {
        return $this->json(TransactionOutput::from($update($user, $id, $in)));
    }

    #[Route('/{id}/reversal', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'transaction_reverse')]
    public function reverse(Uuid $id, #[CurrentUser] User $user, ReverseTransaction $reverse): JsonResponse
    {
        return $this->json(TransactionOutput::from($reverse($user, $id)), 201);
    }
}
