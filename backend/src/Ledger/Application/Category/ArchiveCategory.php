<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use App\Ledger\Application\Recurrence\PauseRules;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Transaction;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

final readonly class ArchiveCategory
{
    public function __construct(private EntityManagerInterface $em, private AuditLogger $audit, private PauseRules $pauseRules)
    {
    }

    /** @return int número de transações movidas para $target */
    public function __invoke(Category $category, ?Category $target, User $user): int
    {
        if ($category->hasActiveChildren()) {
            throw new ConflictHttpException('Archive or move the subcategories first.');
        }
        if (null !== $target) {
            if ($target === $category) {
                throw new \DomainException('Target category must be different from the archived one.');
            }
            if ($target->getKind() !== $category->getKind()) {
                throw new \DomainException('Target category must have the same kind.');
            }
            if ($target->isArchived()) {
                throw new \DomainException('Target category is archived.');
            }
        }

        return $this->em->wrapInTransaction(function () use ($category, $target, $user): int {
            $moved = null === $target ? 0 : $this->reassign($category, $target, $user);
            // arquivar outra vez é válido, mas só conta como evento se mudar alguma coisa
            if (!$category->isArchived() || null !== $target) {
                $this->audit->record($user, 'category.archived', 'category', $category->getId(),
                    null === $target ? [] : ['reassignedTo' => (string) $target->getId(), 'movedTransactions' => $moved]);
            }
            $category->archive();
            if (null === $target) {
                $this->pauseRules->forCategory($category);
            }

            return $moved;
        });
    }

    /** O UPDATE em DQL não atualiza as transações que já estejam carregadas em memória. */
    private function reassign(Category $from, Category $to, User $user): int
    {
        /** @var int $moved */
        $moved = $this->em->createQuery(
            'UPDATE '.Transaction::class.' t SET t.category = :to WHERE t.category = :from AND t.user = :user'
        )
            ->setParameter('to', $to->getId(), UuidType::NAME)
            ->setParameter('from', $from->getId(), UuidType::NAME)
            ->setParameter('user', $user->getId(), UuidType::NAME)
            ->execute();

        // as recorrências também, senão continuavam a lançar transações na categoria arquivada
        $this->em->createQuery(
            'UPDATE '.RecurrenceRule::class.' r SET r.category = :to WHERE r.category = :from AND r.user = :user'
        )
            ->setParameter('to', $to->getId(), UuidType::NAME)
            ->setParameter('from', $from->getId(), UuidType::NAME)
            ->setParameter('user', $user->getId(), UuidType::NAME)
            ->execute();

        return $moved;
    }
}
