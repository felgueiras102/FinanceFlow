<?php

declare(strict_types=1);

namespace App\Tests\Goals\Domain;

use App\Goals\Domain\GoalNotActive;
use App\Goals\Domain\GoalStatus;
use App\Goals\Domain\SavingsGoal;
use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use Brick\Money\Money;
use PHPUnit\Framework\TestCase;

final class SavingsGoalTest extends TestCase
{
    private User $user;
    private Account $account;

    protected function setUp(): void
    {
        $this->user = new User('ana@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $this->account = new Account($this->user, 'Poupança', AccountType::SAVINGS, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
    }

    private function goal(string $target = '200'): SavingsGoal
    {
        return new SavingsGoal($this->user, ' Férias ', Money::of($target, 'EUR'));
    }

    private function contribute(SavingsGoal $goal, string $amount): void
    {
        $goal->contribute($this->account, Money::of($amount, 'EUR'), new \DateTimeImmutable('2026-12-13'));
    }

    public function testProgressWhileActive(): void
    {
        $goal = $this->goal();
        $this->contribute($goal, '30');
        $this->contribute($goal, '20');

        self::assertSame('Férias', $goal->getName());
        self::assertSame(25, $goal->progressPercent());
        self::assertSame('50.00', (string) $goal->totalContributed()->getAmount());
        self::assertSame('150.00', (string) $goal->remaining()->getAmount());
        self::assertSame(GoalStatus::ACTIVE, $goal->getStatus());
    }

    public function testReachingTheTargetExactlyMarksItAchieved(): void
    {
        $goal = $this->goal();
        $this->contribute($goal, '150');
        $this->contribute($goal, '50');

        self::assertSame(GoalStatus::ACHIEVED, $goal->getStatus());
        self::assertSame(100, $goal->progressPercent());
        self::assertSame('0.00', (string) $goal->remaining()->getAmount());
    }

    public function testCannotContributeToAnAchievedGoal(): void
    {
        $goal = $this->goal();
        $this->contribute($goal, '200');

        $this->expectException(GoalNotActive::class);
        $this->contribute($goal, '1');
    }

    public function testChangingTheTargetRecalculatesTheStatus(): void
    {
        $goal = $this->goal();
        $this->contribute($goal, '60');

        $goal->changeTarget(Money::of('50', 'EUR'));
        self::assertSame(GoalStatus::ACHIEVED, $goal->getStatus());
        self::assertSame(120, $goal->progressPercent());   // pode passar de 100
        self::assertSame('0.00', (string) $goal->remaining()->getAmount());   // nunca negativo

        $goal->changeTarget(Money::of('500', 'EUR'));
        self::assertSame(GoalStatus::ACTIVE, $goal->getStatus());
        self::assertSame(12, $goal->progressPercent());
    }

    public function testProgressIsRoundedDown(): void
    {
        $goal = $this->goal('300');
        $this->contribute($goal, '100');

        self::assertSame(33, $goal->progressPercent());
    }

    public function testCancelledGoalCannotBeChangedNorReceiveContributions(): void
    {
        $goal = $this->goal();
        $this->contribute($goal, '200');
        $goal->cancel();
        $goal->cancel();   // idempotente

        self::assertSame(GoalStatus::CANCELLED, $goal->getStatus());
        foreach ([
            fn () => $this->contribute($goal, '1'),
            static fn () => $goal->rename('Outro'),
            static fn () => $goal->changeTarget(Money::of('10', 'EUR')),
            static fn () => $goal->changeTargetDate(null),
        ] as $change) {
            try {
                $change();
                self::fail('Devia ter lançado GoalNotActive.');
            } catch (GoalNotActive) {
            }
        }
        self::assertSame(GoalStatus::CANCELLED, $goal->getStatus());
    }

    public function testArchivedAccountOrAnotherCurrencyIsRejected(): void
    {
        $goal = $this->goal();
        $usd = new Account($this->user, 'USD', AccountType::CHECKING, Money::of('0', 'USD'), new \DateTimeImmutable('2026-01-01'));
        $this->account->archive();

        foreach ([[$this->account, 'Account is archived.'], [$usd, 'Account currency must match the goal currency.']] as [$account, $message]) {
            try {
                $goal->contribute($account, Money::of('10', 'EUR'), new \DateTimeImmutable('2026-12-13'));
                self::fail('Devia ter lançado DomainException.');
            } catch (\DomainException $e) {
                self::assertNotInstanceOf(GoalNotActive::class, $e);
                self::assertSame($message, $e->getMessage());
            }
        }
        self::assertSame([], $goal->getContributions());
    }

    public function testAccountOfAnotherUserIsRejected(): void
    {
        $bob = new User('bob@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $account = new Account($bob, 'Bob', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));

        $this->expectExceptionMessage('Account belongs to another user.');
        $this->goal()->contribute($account, Money::of('10', 'EUR'), new \DateTimeImmutable('2026-12-13'));
    }

    public function testTargetMustBePositive(): void
    {
        $this->expectExceptionMessage('Target must be positive.');
        $this->goal('0');
    }

    public function testProgressNeverOverflows(): void
    {
        $goal = $this->goal('0.01');
        $this->contribute($goal, '999999999999999');

        self::assertSame(999999, $goal->progressPercent());
    }
}
