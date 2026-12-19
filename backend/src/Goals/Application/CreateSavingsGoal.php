<?php

declare(strict_types=1);

namespace App\Goals\Application;

use App\Goals\Domain\SavingsGoal;
use App\Identity\Domain\User;
use App\Shared\Domain\Money\MoneyFactory;
use Doctrine\ORM\EntityManagerInterface;

final readonly class CreateSavingsGoal
{
    public function __construct(private EntityManagerInterface $em)
    {
    }

    public function __invoke(User $user, CreateSavingsGoalInput $in): SavingsGoal
    {
        // alvo zero ou com casas a mais → InvalidAmount (\DomainException) → 422
        $goal = new SavingsGoal(
            $user,
            $in->name,
            MoneyFactory::fromInput($in->targetAmount, $user->getBaseCurrency()),
            null === $in->targetDate ? null : new \DateTimeImmutable($in->targetDate),
        );
        $this->em->persist($goal);
        $this->em->flush();

        return $goal;
    }
}
