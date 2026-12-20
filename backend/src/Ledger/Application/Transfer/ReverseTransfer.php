<?php

declare(strict_types=1);

namespace App\Ledger\Application\Transfer;

use App\Audit\Application\AuditLogger;
use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Ledger\Domain\Transfer;
use App\Ledger\Domain\TransferAlreadyReversed;
use App\Ledger\Infrastructure\TransferRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class ReverseTransfer
{
    public function __construct(
        private TransferRepository $transfers,
        private AuditLogger $audit,
        private EntityManagerInterface $em,
        private UserClock $clock,
    ) {
    }

    /** @return Transfer a transferência inversa */
    public function __invoke(User $user, Uuid $id): Transfer
    {
        $original = $this->transfers->findOwned($id, $user)
            ?? throw new NotFoundHttpException('Transfer not found.');
        // a data do estorno é "hoje" no fuso do utilizador, não em UTC
        $today = $this->clock->today($user);

        try {
            return $this->em->wrapInTransaction(function () use ($original, $user, $today): Transfer {
                // espera por estornos e edições em curso e relê a linha já com o resultado deles
                $this->em->refresh($original, LockMode::PESSIMISTIC_WRITE);
                $reversal = $original->reverse($today);
                $this->em->persist($reversal);
                foreach ($reversal->getLegs() as $leg) {
                    $this->em->persist($leg);
                }
                $this->audit->record($user, 'transfer.reversed', 'transfer', $original->getId(), ['reversalId' => (string) $reversal->getId()]);

                return $reversal;
            });
        } catch (TransferAlreadyReversed|UniqueConstraintViolationException $e) {
            throw new ConflictHttpException('Transfer is already reversed.', $e);
        }
    }
}
