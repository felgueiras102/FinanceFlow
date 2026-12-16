<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use App\Identity\Domain\User;
use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionType;
use App\Ledger\Infrastructure\AccountRepository;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class RecordTransaction
{
    public function __construct(
        private AccountRepository $accounts,
        private CategoryRepository $categories,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, CreateTransactionInput $in): Transaction
    {
        $account = $this->accounts->findOwned(Uuid::fromString($in->accountId), $user)
            ?? throw new NotFoundHttpException('Account not found.');
        $category = $this->categories->findOwned(Uuid::fromString($in->categoryId), $user)
            ?? throw new NotFoundHttpException('Category not found.');

        $transaction = Transaction::record(
            user: $user,
            account: $account,
            category: $category,
            type: TransactionType::from($in->type),
            amount: MoneyFactory::fromInput($in->amount, $account->getCurrency()),
            date: new \DateTimeImmutable($in->date),
            description: $in->description,
        );
        $this->em->persist($transaction);
        $this->em->flush();

        return $transaction;
    }
}
