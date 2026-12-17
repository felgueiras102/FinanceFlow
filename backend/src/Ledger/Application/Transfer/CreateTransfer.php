<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use App\Identity\Domain\User;
use App\Ledger\Domain\Transfer;
use App\Ledger\Infrastructure\AccountRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class CreateTransfer
{
    public function __construct(private AccountRepository $accounts, private EntityManagerInterface $em)
    {
    }

    public function __invoke(User $user, CreateTransferInput $in): Transfer
    {
        // primeiro carregar (404 se for de outro utilizador), só depois validar (422)
        $from = $this->accounts->findOwned(Uuid::fromString($in->fromAccountId), $user)
            ?? throw new NotFoundHttpException('Account not found.');
        $to = $this->accounts->findOwned(Uuid::fromString($in->toAccountId), $user)
            ?? throw new NotFoundHttpException('Account not found.');

        $transfer = Transfer::create(
            user: $user,
            from: $from,
            to: $to,
            amount: MoneyFactory::fromInput($in->amount, $from->getCurrency()),
            date: new \DateTimeImmutable($in->date),
            description: $in->description,
        );

        // a transferência e as duas pernas ficam gravadas juntas ou não fica nada
        return $this->em->wrapInTransaction(function () use ($transfer): Transfer {
            $this->em->persist($transfer);
            foreach ($transfer->getLegs() as $leg) {
                $this->em->persist($leg);
            }

            return $transfer;
        });
    }
}
