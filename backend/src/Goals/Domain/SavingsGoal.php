<?php

declare(strict_types=1);

namespace App\Goals\Domain;

use App\Goals\Infrastructure\SavingsGoalRepository;
use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Shared\Domain\UserOwned;
use Brick\Math\RoundingMode;
use Brick\Money\Money;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * Objetivo de poupança. As contribuições são alocações virtuais: reservam dinheiro de uma conta,
 * mas não criam transações nem mudam o saldo.
 */
#[ORM\Entity(repositoryClass: SavingsGoalRepository::class)]
#[ORM\Table(name: 'savings_goal')]
#[ORM\Index(name: 'idx_goal_user', columns: ['user_id'])]
class SavingsGoal implements UserOwned
{
    /** Um alvo de 0,01 com uma contribuição enorme não cabia num inteiro. */
    private const int MAX_PERCENT = 999_999;

    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\Column(length: 100)] private string $name;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $targetAmount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column(type: 'date_immutable', nullable: true)] private ?\DateTimeImmutable $targetDate;
    #[ORM\Column(enumType: GoalStatus::class)] private GoalStatus $status = GoalStatus::ACTIVE;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** @var Collection<int, GoalContribution> */
    #[ORM\OneToMany(targetEntity: GoalContribution::class, mappedBy: 'goal', cascade: ['persist'])]
    #[ORM\OrderBy(['contributedAt' => 'ASC', 'id' => 'ASC'])]
    private Collection $contributions;

    public function __construct(User $user, string $name, Money $target, ?\DateTimeImmutable $targetDate = null)
    {
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->rename($name);
        $this->targetDate = $targetDate;
        $this->contributions = new ArrayCollection();
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        $this->changeTarget($target);
    }

    public function contribute(Account $account, Money $amount, \DateTimeImmutable $on, ?string $note = null): GoalContribution
    {
        if (GoalStatus::ACTIVE !== $this->status) {
            throw new GoalNotActive('Goal is not active.');
        }
        if (!$amount->isPositive()) {
            throw new \DomainException('Contribution must be positive.');
        }
        if (!$account->getOwnerId()->equals($this->getOwnerId())) {
            throw new \DomainException('Account belongs to another user.');
        }
        if ($account->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        if ($account->getCurrency() !== $this->currency || $amount->getCurrency()->getCurrencyCode() !== $this->currency) {
            throw new \DomainException('Account currency must match the goal currency.');
        }
        $contribution = new GoalContribution($this, $account, $amount, $on, $note);
        $this->contributions->add($contribution);
        $this->refreshStatus();

        return $contribution;
    }

    public function rename(string $name): void
    {
        $this->assertEditable();
        $this->name = trim($name);
    }

    public function changeTarget(Money $target): void
    {
        $this->assertEditable();
        if (!$target->isPositive()) {
            throw new \DomainException('Target must be positive.');
        }
        $currency = $target->getCurrency()->getCurrencyCode();
        // as contribuições já feitas estão na moeda do objetivo
        if (isset($this->currency) && $currency !== $this->currency) {
            throw new \DomainException('The goal currency cannot be changed.');
        }
        $this->targetAmount = (string) $target->getAmount();
        $this->currency = $currency;
        // baixar o alvo pode tornar o objetivo alcançado, e subi-lo pode reativá-lo
        $this->refreshStatus();
    }

    public function changeTargetDate(?\DateTimeImmutable $targetDate): void
    {
        $this->assertEditable();
        $this->targetDate = $targetDate;
    }

    /** Idempotente. Mantém o histórico; as alocações deixam de contar no "disponível" das contas. */
    public function cancel(): void
    {
        $this->status = GoalStatus::CANCELLED;
    }

    public function totalContributed(): Money
    {
        $total = Money::zero($this->currency);
        foreach ($this->contributions as $contribution) {
            $total = $total->plus($contribution->getAmount());
        }

        return $total;
    }

    /** O que falta para o alvo; nunca negativo. */
    public function remaining(): Money
    {
        $remaining = $this->getTarget()->minus($this->totalContributed());

        return $remaining->isNegative() ? Money::zero($this->currency) : $remaining;
    }

    /** floor(contribuído × 100 / alvo); pode passar de 100 se o alvo baixar, até ao MAX_PERCENT. */
    public function progressPercent(): int
    {
        $percent = $this->totalContributed()->getAmount()->multipliedBy(100)
            ->dividedBy($this->getTarget()->getAmount(), 0, RoundingMode::Down);

        return $percent->isGreaterThan(self::MAX_PERCENT) ? self::MAX_PERCENT : $percent->toInt();
    }

    private function refreshStatus(): void
    {
        if (GoalStatus::CANCELLED === $this->status) {
            return;
        }
        $this->status = $this->totalContributed()->isGreaterThanOrEqualTo($this->getTarget())
            ? GoalStatus::ACHIEVED : GoalStatus::ACTIVE;
    }

    private function assertEditable(): void
    {
        if (GoalStatus::CANCELLED === $this->status) {
            throw new GoalNotActive('Goal is cancelled.');
        }
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function getTarget(): Money
    {
        return Money::of($this->targetAmount, $this->currency);
    }

    public function getCurrency(): string
    {
        return $this->currency;
    }

    public function getTargetDate(): ?\DateTimeImmutable
    {
        return $this->targetDate;
    }

    public function getStatus(): GoalStatus
    {
        return $this->status;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    /** @return list<GoalContribution> pela data da contribuição e, no mesmo dia, pela ordem de criação */
    public function getContributions(): array
    {
        // o OrderBy só se aplica ao carregar da BD; uma contribuição acabada de criar fica no fim da coleção
        $contributions = array_values($this->contributions->toArray());
        usort($contributions, static fn (GoalContribution $a, GoalContribution $b): int => [$a->getContributedAt(), $a->getId()->toRfc4122()] <=> [$b->getContributedAt(), $b->getId()->toRfc4122()]);

        return $contributions;
    }
}
