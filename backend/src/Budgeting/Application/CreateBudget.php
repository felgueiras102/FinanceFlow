<?php

declare(strict_types=1);

namespace App\Budgeting\Application;

use App\Budgeting\Domain\Budget;
use App\Budgeting\Infrastructure\BudgetRepository;
use App\Identity\Domain\User;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

final readonly class CreateBudget
{
    private const string DUPLICATE = 'A budget already exists for this category and month.';

    public function __construct(
        private CategoryRepository $categories,
        private BudgetRepository $budgets,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(User $user, CreateBudgetInput $in): Budget
    {
        $category = $this->categories->findOwned(Uuid::fromString($in->categoryId), $user)
            ?? throw new NotFoundHttpException('Category not found.');
        // '!' põe o dia a 1 e a hora a 00:00; o formato já foi validado no DTO
        $month = \DateTimeImmutable::createFromFormat('!Y-m', $in->month)
            ?: throw new \LogicException('Invalid month.');

        // categoria de rendimento ou arquivada, ou limite <= 0 → \DomainException → 422 (ProblemDetailsListener)
        $budget = new Budget($user, $category, $month, MoneyFactory::fromInput($in->limit, $user->getBaseCurrency()));

        // verificação prévia para o caso normal; o catch cobre dois pedidos em simultâneo
        if ($this->budgets->existsFor($user, $category, $budget->getPeriodStart())) {
            throw new ConflictHttpException(self::DUPLICATE);
        }
        $this->em->persist($budget);
        try {
            $this->em->flush();
        } catch (UniqueConstraintViolationException $e) {
            throw new ConflictHttpException(self::DUPLICATE, $e);
        }

        return $budget;
    }
}
