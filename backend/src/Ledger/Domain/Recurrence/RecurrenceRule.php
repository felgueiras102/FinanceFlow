<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\TransactionType;
use App\Ledger\Infrastructure\RecurrenceRuleRepository;
use App\Shared\Domain\UserOwned;
use Brick\Money\Money;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * Uma transação (rendimento ou despesa) que se repete. Na v1 não há transferências recorrentes.
 *
 * Para mudar a frequência ou o início, pausa-se esta regra e cria-se outra: assim as ocorrências já
 * geradas continuam coerentes com a regra que as gerou.
 */
#[ORM\Entity(repositoryClass: RecurrenceRuleRepository::class)]
#[ORM\Table(name: 'recurrence_rule')]
#[ORM\Index(name: 'idx_rule_status_next', columns: ['status', 'next_occurrence_date'])]
#[ORM\Index(name: 'idx_rule_user', columns: ['user_id'])]
class RecurrenceRule implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Account $account;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private Category $category;
    #[ORM\Column(enumType: TransactionType::class)] private TransactionType $type;
    #[ORM\Column(type: 'decimal', precision: 19, scale: 4)] private string $amount;
    #[ORM\Column(length: 3, options: ['fixed' => true])] private string $currency;
    #[ORM\Column(length: 255)] private string $description;
    #[ORM\Column(enumType: Frequency::class)] private Frequency $frequency;
    #[ORM\Column(type: 'smallint')] private int $intervalCount;
    // só nas regras mensais e anuais; um dia que o mês não tem passa a ser o último
    #[ORM\Column(type: 'smallint', nullable: true)] private ?int $dayOfMonth;
    #[ORM\Column(type: 'date_immutable')] private \DateTimeImmutable $startDate;
    #[ORM\Column(type: 'date_immutable', nullable: true)] private ?\DateTimeImmutable $endDate;
    // null só quando a regra terminou (ENDED)
    #[ORM\Column(type: 'date_immutable', nullable: true)] private ?\DateTimeImmutable $nextOccurrenceDate = null;
    #[ORM\Column(enumType: RecurrenceStatus::class)] private RecurrenceStatus $status = RecurrenceStatus::ACTIVE;
    #[ORM\Column] private \DateTimeImmutable $createdAt;
    /** Com $dayOfMonth null numa regra mensal ou anual, usa o dia de $startDate. */
    public function __construct(User $user, Account $account, Category $category, TransactionType $type, Money $amount,
        string $description, Frequency $frequency, int $intervalCount, ?int $dayOfMonth,
        \DateTimeImmutable $startDate, ?\DateTimeImmutable $endDate, OccurrenceCalculator $calc)
    {
        if (TransactionType::INCOME !== $type && TransactionType::EXPENSE !== $type) {
            throw new \DomainException('Only income and expense rules are supported.');
        }
        if (!$account->getOwnerId()->equals($user->getId())) {
            throw new \DomainException('Account belongs to another user.');
        }
        if ($account->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        // the occurrences are never before the start: so none is before the opening either
        $account->assertOpenOn($startDate);
        if ($intervalCount < 1) {
            throw new \DomainException('intervalCount must be at least 1.');
        }
        if (null !== $dayOfMonth && !$frequency->usesDayOfMonth()) {
            throw new \DomainException('dayOfMonth only applies to MONTHLY and YEARLY rules.');
        }
        if (null !== $dayOfMonth && ($dayOfMonth < 1 || $dayOfMonth > 31)) {
            throw new \DomainException('dayOfMonth must be between 1 and 31.');
        }
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->account = $account;
        $this->type = $type;
        $this->currency = $account->getCurrency();
        $this->assertCategoryUsable($category);
        $this->category = $category;
        $this->changeAmount($amount);
        $this->changeDescription($description);
        $this->frequency = $frequency;
        $this->intervalCount = $intervalCount;
        $this->dayOfMonth = $frequency->usesDayOfMonth() ? ($dayOfMonth ?? (int) $startDate->format('j')) : null;
        $this->startDate = Schedule::day($startDate);
        $this->endDate = null;
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        $this->changeEndDate($endDate);
        $this->moveTo($calc->firstOnOrAfter($this->schedule(), $this->startDate));
    }

    public function schedule(): Schedule
    {
        return new Schedule($this->frequency, $this->intervalCount, $this->dayOfMonth, $this->startDate, $this->endDate);
    }

    public function pause(): void
    {
        if (RecurrenceStatus::ACTIVE !== $this->status) {
            throw new InvalidRecurrenceTransition('Only active rules can be paused.');
        }
        $this->status = RecurrenceStatus::PAUSED;
    }

    /** Recomeça na primeira ocorrência a partir de hoje: o que ficou para trás durante a pausa não é gerado. */
    public function resume(\DateTimeImmutable $today, OccurrenceCalculator $calc): void
    {
        if (RecurrenceStatus::PAUSED !== $this->status) {
            throw new InvalidRecurrenceTransition('Only paused rules can be resumed.');
        }
        if ($this->account->isArchived()) {
            throw new \DomainException('Account is archived.');
        }
        if ($this->category->isArchived()) {
            throw new \DomainException('Category is archived.');
        }
        $this->status = RecurrenceStatus::ACTIVE;
        $this->moveTo($calc->firstOnOrAfter($this->schedule(), $today));
    }

    /** Usado na criação, no resume, ao mudar o endDate e pelo gerador. Com null, a regra termina. */
    public function moveTo(?\DateTimeImmutable $next): void
    {
        $this->nextOccurrenceDate = null === $next ? null : Schedule::day($next);
        if (null === $next) {
            $this->status = RecurrenceStatus::ENDED;
        }
    }

    public function changeAmount(Money $amount): void
    {
        $this->assertNotEnded();
        if (!$amount->isPositive()) {
            throw new \DomainException('Amount must be positive.');
        }
        if ($amount->getCurrency()->getCurrencyCode() !== $this->currency) {
            throw new \DomainException('Currency must match the account currency.');
        }
        $this->amount = (string) $amount->getAmount();
    }

    public function changeDescription(string $description): void
    {
        $this->assertNotEnded();
        $this->description = trim($description);
    }

    /** Mesmas regras de uma transação: categoria do dono, ativa e do mesmo tipo. */
    public function changeCategory(Category $category): void
    {
        $this->assertNotEnded();
        if ($category === $this->category) {
            return;   // manter a categoria atual é válido, mesmo que entretanto tenha sido arquivada
        }
        $this->assertCategoryUsable($category);
        $this->category = $category;
    }

    private function assertCategoryUsable(Category $category): void
    {
        if (!$category->getOwnerId()->equals($this->user->getId())) {
            throw new \DomainException('Category belongs to another user.');
        }
        if ($category->isArchived()) {
            throw new \DomainException('Category is archived.');
        }
        if ($category->getKind()->value !== $this->type->value) {
            throw new \DomainException('Category kind does not match transaction type.');
        }
    }

    /** Com null, a regra deixa de ter fim. Se a próxima ocorrência passar a ficar depois do fim, a regra termina. */
    public function changeEndDate(?\DateTimeImmutable $endDate): void
    {
        $this->assertNotEnded();
        $endDate = null === $endDate ? null : Schedule::day($endDate);
        if (null !== $endDate && $endDate < $this->startDate) {
            throw new \DomainException('endDate must be on or after startDate.');
        }
        $this->endDate = $endDate;
        if (null !== $endDate && null !== $this->nextOccurrenceDate && $this->nextOccurrenceDate > $endDate) {
            $this->moveTo(null);
        }
    }

    private function assertNotEnded(): void
    {
        if (RecurrenceStatus::ENDED === $this->status) {
            throw new \DomainException('Ended rules cannot be changed. Create a new rule.');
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

    public function getUser(): User
    {
        return $this->user;
    }

    public function getAccount(): Account
    {
        return $this->account;
    }

    public function getCategory(): Category
    {
        return $this->category;
    }

    public function getType(): TransactionType
    {
        return $this->type;
    }

    public function getAmount(): Money
    {
        return Money::of($this->amount, $this->currency);
    }

    public function getDescription(): string
    {
        return $this->description;
    }

    public function getFrequency(): Frequency
    {
        return $this->frequency;
    }

    public function getIntervalCount(): int
    {
        return $this->intervalCount;
    }

    public function getDayOfMonth(): ?int
    {
        return $this->dayOfMonth;
    }

    public function getStartDate(): \DateTimeImmutable
    {
        return $this->startDate;
    }

    public function getEndDate(): ?\DateTimeImmutable
    {
        return $this->endDate;
    }

    public function getNextOccurrenceDate(): ?\DateTimeImmutable
    {
        return $this->nextOccurrenceDate;
    }

    public function getStatus(): RecurrenceStatus
    {
        return $this->status;
    }
}
