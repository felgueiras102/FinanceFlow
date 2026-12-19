<?php

declare(strict_types=1);

namespace App\Goals\Domain;

use App\Ledger\Domain\Account;
use Brick\Money\Money;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/** Reserva de um montante de uma conta para um objetivo. É um registo: não tem setters. */
#[ORM\Entity]
#[ORM\Table(name: 'goal_contribution')]
// o AccountAllocations soma por conta
#[ORM\Index(name: 'idx_contribution_account', columns: ['account_id'])]
#[ORM\Index(name: 'idx_contribution_goal', columns: ['goal_id'])]
class GoalContribution
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne(inversedBy: 'contributions'), ORM\JoinColumn(nullable: false)] private SavingsGoal $goal;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $account;
    // na moeda do objetivo (igual à da conta)
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $amount;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $contributedAt;
    #[ORM\Column(length: 255, nullable: true)] private ?string $note;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** @internal só o SavingsGoal::contribute() cria contribuições, depois de validar as regras */
    public function __construct(SavingsGoal $goal, Account $account, Money $amount, \DateTimeImmutable $on, ?string $note)
    {
        $this->id = Uuid::v7();
        $this->goal = $goal;
        $this->account = $account;
        $this->amount = (string) $amount->getAmount();
        $this->contributedAt = $on;
        $note = null === $note ? null : trim($note);
        $this->note = '' === $note ? null : $note;
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getGoal(): SavingsGoal
    {
        return $this->goal;
    }

    public function getAccount(): Account
    {
        return $this->account;
    }

    public function getAmount(): Money
    {
        return Money::of($this->amount, $this->goal->getCurrency());
    }

    public function getContributedAt(): \DateTimeImmutable
    {
        return $this->contributedAt;
    }

    public function getNote(): ?string
    {
        return $this->note;
    }
}
