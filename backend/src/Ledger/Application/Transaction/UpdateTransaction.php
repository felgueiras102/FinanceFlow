<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use App\Ledger\Domain\Transaction;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Ledger\Infrastructure\TransactionRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class UpdateTransaction
{
    public function __construct(
        private TransactionRepository $transactions,
        private CategoryRepository $categories,
        private AuditLogger $audit,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, Uuid $id, UpdateTransactionInput $in): Transaction
    {
        $transaction = $this->transactions->findOwned($id, $user)
            ?? throw new NotFoundHttpException('Transaction not found.');
        $category = null === $in->categoryId ? null : $this->categories->findOwned(Uuid::fromString($in->categoryId), $user)
            ?? throw new NotFoundHttpException('Category not found.');

        $this->em->wrapInTransaction(function () use ($transaction, $category, $user, $in): void {
            // sem o bloqueio, um estorno em simultâneo podia copiar o valor antigo
            $this->em->refresh($transaction, LockMode::PESSIMISTIC_WRITE);

            $before = $transaction->snapshot();
            $transaction->edit(
                description: $in->description,
                category: $category,
                date: null === $in->date ? null : new \DateTimeImmutable($in->date),
                amount: null === $in->amount ? null : MoneyFactory::fromInput($in->amount, $transaction->getAccount()->getCurrency()),
            );

            $changes = [];
            foreach ($transaction->snapshot() as $field => $value) {
                if ($before[$field] !== $value) {
                    $changes[$field] = ['from' => $before[$field], 'to' => $value];
                }
            }
            if ([] !== $changes) {
                $this->audit->record($user, 'transaction.updated', 'transaction', $transaction->getId(), $changes);
            }
        });

        return $transaction;
    }
}
