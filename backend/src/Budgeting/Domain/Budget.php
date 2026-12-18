<?php

declare(strict_types=1);

namespace App\Budgeting\Domain;

use App\Budgeting\Infrastructure\BudgetRepository;
use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Shared\Domain\UserOwned;
use Brick\Money\Money;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/** Limite mensal de gasto numa categoria de despesa. Numa categoria-mãe inclui as subcategorias. */
#[ORM\Entity(repositoryClass: BudgetRepository::class)]
#[ORM\Table(name: 'budget')]
#[ORM\UniqueConstraint(name: 'uniq_budget_period', columns: ['user_id', 'category_id', 'period_start'])]
class Budget implements UserOwned
{
    public const string PERIOD_MONTHLY = 'MONTHLY';

    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Category $category;
    #[ORM\Column(length: 10)] private string $periodType = self::PERIOD_MONTHLY;
    // sempre o dia 1 do mês
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $periodStart;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $limitAmount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    public function __construct(User $user, Category $category, \DateTimeImmutable $month, Money $limit)
    {
        if (!$category->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Category belongs to another user.');
        }
        if (CategoryKind::EXPENSE !== $category->getKind()) {
            throw new \DomainException('Budgets only apply to expense categories.');
        }
        if ($category->isArchived()) {
            throw new \DomainException('Category is archived.');
        }
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->category = $category;
        $this->periodStart = self::monthStart($month);
        $this->changeLimit($limit);
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    /** Dia 1 do mês de $date, à meia-noite. */
    public static function monthStart(\DateTimeImmutable $date): \DateTimeImmutable
    {
        return $date->modify('first day of this month')->setTime(0, 0);
    }

    public function changeLimit(Money $limit): void
    {
        if (!$limit->isPositive()) {
            throw new \DomainException('Limit must be positive.');
        }
        $this->limitAmount = (string) $limit->getAmount();
        $this->currency = $limit->getCurrency()->getCurrencyCode();
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getCategory(): Category
    {
        return $this->category;
    }

    public function getPeriodType(): string
    {
        return $this->periodType;
    }

    public function getPeriodStart(): \DateTimeImmutable
    {
        return $this->periodStart;
    }

    public function getPeriodEnd(): \DateTimeImmutable
    {
        return $this->periodStart->modify('last day of this month');
    }

    public function getLimit(): Money
    {
        return Money::of($this->limitAmount, $this->currency);
    }

    public function getCurrency(): string
    {
        return $this->currency;
    }
}
