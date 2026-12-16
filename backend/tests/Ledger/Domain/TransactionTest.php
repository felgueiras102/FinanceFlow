<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionType;
use Brick\Money\Money;
use PHPUnit\Framework\TestCase;

/** Regras que a API não deixa violar, mas que também valem para outros pontos de entrada. */
final class TransactionTest extends TestCase
{
    private User $user;
    private Account $account;
    private Category $category;

    protected function setUp(): void
    {
        $this->user = self::user('a@example.test');
        $this->account = self::account($this->user);
        $this->category = new Category($this->user, 'Casa', CategoryKind::EXPENSE);
    }

    private static function user(string $email): User
    {
        return new User($email, 'Europe/Lisbon', 'pt-PT', 'EUR');
    }

    private static function account(User $user): Account
    {
        return new Account($user, 'Conta', AccountType::CHECKING, Money::zero('EUR'), new \DateTimeImmutable('2026-01-01'));
    }

    private function record(?Account $account = null, ?Category $category = null, TransactionType $type = TransactionType::EXPENSE, string $amount = '1.00', string $currency = 'EUR'): Transaction
    {
        return Transaction::record($this->user, $account ?? $this->account, $category ?? $this->category, $type,
            Money::of($amount, $currency), new \DateTimeImmutable('2026-03-01'));
    }

    public function testTransferLegIsRejected(): void
    {
        $this->expectExceptionObject(new \DomainException('Transfers cannot be recorded as a single transaction.'));
        $this->record(type: TransactionType::TRANSFER_IN);
    }

    public function testNonPositiveAmountIsRejected(): void
    {
        $this->expectExceptionObject(new \DomainException('Amount must be positive.'));
        $this->record(amount: '-1.00');
    }

    public function testOtherCurrencyIsRejected(): void
    {
        $this->expectExceptionObject(new \DomainException('Currency must match the account currency.'));
        $this->record(currency: 'USD');
    }

    public function testAccountOfAnotherUserIsRejected(): void
    {
        $this->expectExceptionObject(new \DomainException('Account belongs to another user.'));
        $this->record(account: self::account(self::user('b@example.test')));
    }

    public function testCategoryOfAnotherUserIsRejected(): void
    {
        $this->expectExceptionObject(new \DomainException('Category belongs to another user.'));
        $this->record(category: new Category(self::user('b@example.test'), 'Casa', CategoryKind::EXPENSE));
    }
}
