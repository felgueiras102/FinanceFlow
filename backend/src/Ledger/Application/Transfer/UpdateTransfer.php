<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use App\Ledger\Domain\Transfer;
use App\Ledger\Infrastructure\TransferRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class UpdateTransfer
{
    public function __construct(
        private TransferRepository $transfers,
        private AuditLogger $audit,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, Uuid $id, UpdateTransferInput $in): Transfer
    {
        $transfer = $this->transfers->findOwned($id, $user)
            ?? throw new NotFoundHttpException('Transfer not found.');

        // a transferência, as duas pernas e o evento de auditoria ficam no mesmo commit
        $this->em->wrapInTransaction(function () use ($transfer, $user, $in): void {
            // sem o bloqueio, um estorno em simultâneo podia copiar o valor antigo
            $this->em->refresh($transfer, LockMode::PESSIMISTIC_WRITE);

            $before = $transfer->snapshot();
            $transfer->update(
                amount: null === $in->amount ? null : MoneyFactory::fromInput($in->amount, $transfer->getAmount()->getCurrency()->getCurrencyCode()),
                date: null === $in->date ? null : new \DateTimeImmutable($in->date),
                description: $in->description,
            );

            $changes = [];
            foreach ($transfer->snapshot() as $field => $value) {
                if ($before[$field] !== $value) {
                    $changes[$field] = ['from' => $before[$field], 'to' => $value];
                }
            }
            if ([] !== $changes) {
                $this->audit->record($user, 'transfer.updated', 'transfer', $transfer->getId(), $changes);
            }
        });

        return $transfer;
    }
}
