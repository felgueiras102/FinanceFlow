<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use Brick\Money\Money;
use PHPUnit\Framework\TestCase;

/** O limite de crédito valida-se na entidade, para lá do DTO e da constraint da base de dados. */
final class AccountTest extends TestCase
{
    private static function account(AccountType $type): Account
    {
        $user = new User('a@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');

        return new Account($user, 'Conta', $type, Money::zero('EUR'), new \DateTimeImmutable('2026-01-01'));
    }

    public function testACardKeepsItsLimit(): void
    {
        $card = self::account(AccountType::CREDIT_CARD);
        self::assertNull($card->getCreditLimit());

        $card->changeCreditLimit(Money::of('1500', 'EUR'));
        self::assertTrue(Money::of('1500.00', 'EUR')->isEqualTo($card->getCreditLimit() ?? Money::zero('EUR')));

        $card->changeCreditLimit(null);
        self::assertNull($card->getCreditLimit());
    }

    public function testOnlyCardsHaveALimit(): void
    {
        $this->expectExceptionObject(new \DomainException('Only credit cards have a credit limit.'));

        self::account(AccountType::CHECKING)->changeCreditLimit(Money::of('100', 'EUR'));
    }

    public function testAnyAccountCanClearTheLimit(): void
    {
        $account = self::account(AccountType::CASH);
        $account->changeCreditLimit(null);

        self::assertNull($account->getCreditLimit());
    }

    /** @return iterable<string, array{Money}> */
    public static function invalidLimits(): iterable
    {
        yield 'zero' => [Money::zero('EUR')];
        yield 'negative' => [Money::of('-1', 'EUR')];
        yield 'other currency' => [Money::of('100', 'USD')];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidLimits')]
    public function testTheLimitIsPositiveAndInTheAccountCurrency(Money $limit): void
    {
        $this->expectExceptionObject(new \DomainException('The credit limit must be positive and in the account currency.'));

        self::account(AccountType::CREDIT_CARD)->changeCreditLimit($limit);
    }

    public function testLeavingTheCardTypeClearsTheLimit(): void
    {
        $card = self::account(AccountType::CREDIT_CARD);
        $card->changeCreditLimit(Money::of('1500', 'EUR'));

        $card->changeType(AccountType::CREDIT_CARD);
        self::assertNotNull($card->getCreditLimit());

        $card->changeType(AccountType::SAVINGS);
        self::assertNull($card->getCreditLimit());
    }
}
