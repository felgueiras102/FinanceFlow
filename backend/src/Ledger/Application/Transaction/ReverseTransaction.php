<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transaction;

use App\Audit\Application\AuditLogger;
use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionAlreadyReversed;
use App\Ledger\Infrastructure\TransactionRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class ReverseTransaction
{
    public function __construct(private TransactionRepository $transactions, private EntityManagerInterface $em, private UserClock $clock, private AuditLogger $audit)
    {
    }

    /** @return Transaction a transação compensatória */
    public function __invoke(User $user, Uuid $id): Transaction
    {
        $original = $this->transactions->findOwned($id, $user)
            ?? throw new NotFoundHttpException('Transaction not found.');
        // a data do estorno é "hoje" no fuso do utilizador, não em UTC
        $today = $this->clock->today($user);

        try {
            return $this->em->wrapInTransaction(function () use ($original, $user, $today): Transaction {
                // espera por estornos e edições em curso e relê a linha já com o resultado deles
                $this->em->refresh($original, LockMode::PESSIMISTIC_WRITE);
                $reversal = $original->reverse($today);
                $this->em->persist($reversal);
                $this->audit->record($user, 'transaction.reversed', 'transaction', $original->getId(), ['reversalId' => (string) $reversal->getId()]);

                return $reversal;
            });
        } catch (TransactionAlreadyReversed $e) {
            throw new ConflictHttpException($e->getMessage(), $e);
        }
    }
}
