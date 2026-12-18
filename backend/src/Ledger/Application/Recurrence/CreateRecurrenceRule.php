<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use App\Identity\Domain\User;
use App\Ledger\Domain\Recurrence\Frequency;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\TransactionType;
use App\Ledger\Infrastructure\AccountRepository;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

/**
 * Uma regra com startDate no passado gera as ocorrências em atraso (no máximo 12 por execução do
 * gerador). É o comportamento esperado; no frontend, startDate começa em hoje.
 */
final readonly class CreateRecurrenceRule
{
    public function __construct(
        private AccountRepository $accounts,
        private CategoryRepository $categories,
        private OccurrenceCalculator $calc,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, CreateRecurrenceRuleInput $in): RecurrenceRule
    {
        $account = $this->accounts->findOwned(Uuid::fromString($in->accountId), $user)
            ?? throw new NotFoundHttpException('Account not found.');
        $category = $this->categories->findOwned(Uuid::fromString($in->categoryId), $user)
            ?? throw new NotFoundHttpException('Category not found.');

        // conta arquivada, categoria incompatível ou montante inválido → \DomainException → 422
        $rule = new RecurrenceRule(
            user: $user,
            account: $account,
            category: $category,
            type: TransactionType::from($in->type),
            amount: MoneyFactory::fromInput($in->amount, $account->getCurrency()),
            description: $in->description,
            frequency: Frequency::from($in->frequency),
            intervalCount: $in->intervalCount,
            dayOfMonth: $in->dayOfMonth,
            startDate: new \DateTimeImmutable($in->startDate),
            endDate: null === $in->endDate ? null : new \DateTimeImmutable($in->endDate),
            calc: $this->calc,
        );
        $this->em->persist($rule);
        $this->em->flush();

        return $rule;
    }
}
