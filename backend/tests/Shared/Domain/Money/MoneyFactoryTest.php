<?php

declare(strict_types=1);

namespace App\Tests\Shared\Domain\Money;

use App\Shared\Domain\Money\InvalidAmount;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Math\Exception\RoundingNecessaryException;
use Brick\Math\RoundingMode;
use Brick\Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class MoneyFactoryTest extends TestCase
{
    public function testSumIsExact(): void
    {
        $sum = MoneyFactory::fromInput('0.10', 'EUR')->plus(MoneyFactory::fromInput('0.20', 'EUR'));

        self::assertSame('0.30', MoneyFactory::toApi($sum));
    }

    public function testNeverRoundsImplicitly(): void
    {
        $this->expectException(RoundingNecessaryException::class);
        Money::of('12.345', 'EUR');
    }

    public function testExplicitRoundingToMinorUnit(): void
    {
        self::assertSame('12.34', MoneyFactory::toApi(Money::of('12.345', 'EUR', roundingMode: RoundingMode::HalfEven)));
        self::assertSame('12.36', MoneyFactory::toApi(Money::of('12.355', 'EUR', roundingMode: RoundingMode::HalfEven)));
    }

    public function testReadsDatabaseScale(): void
    {
        self::assertSame('12.34', MoneyFactory::toApi(Money::of('12.3400', 'EUR')));
    }

    #[DataProvider('validInputs')]
    public function testSerializesWithTheDecimalsOfTheCurrency(string $amount, string $currency, string $expected): void
    {
        self::assertSame($expected, MoneyFactory::toApi(MoneyFactory::fromInput($amount, $currency)));
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function validInputs(): iterable
    {
        yield 'two decimals' => ['123.45', 'EUR', '123.45'];
        yield 'integer is padded' => ['5', 'EUR', '5.00'];
        yield 'currency without decimals' => ['500', 'JPY', '500'];
        yield 'currency with three decimals' => ['1.234', 'KWD', '1.234'];
        yield 'largest value of NUMERIC(19,4)' => ['999999999999999.99', 'EUR', '999999999999999.99'];
    }

    #[DataProvider('invalidInputs')]
    public function testRejectsInvalidInput(string $amount, string $currency = 'EUR'): void
    {
        $this->expectException(InvalidAmount::class);
        MoneyFactory::fromInput($amount, $currency);
    }

    /** @return iterable<string, array{0: string, 1?: string}> */
    public static function invalidInputs(): iterable
    {
        yield 'too many decimals' => ['12.345'];
        yield 'decimals in a currency without decimals' => ['12.5', 'JPY'];
        yield 'negative' => ['-5.00'];
        yield 'zero' => ['0.00'];
        yield 'comma' => ['12,34'];
        yield 'text' => ['abc'];
        yield 'empty' => [''];
        yield 'exponent' => ['1e3'];
        yield 'trailing newline' => ["12.34\n"];
        yield 'too large for NUMERIC(19,4)' => ['1000000000000000'];
        yield 'unknown currency' => ['12.34', 'ZZZ'];
    }
}
