<?php

declare(strict_types=1);

namespace App\Tests\Budgeting\Domain;

use App\Budgeting\Domain\BudgetProgress;
use Brick\Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class BudgetProgressTest extends TestCase
{
    #[DataProvider('cases')]
    public function testProgress(string $limit, string $spent, string $remaining, int $percent): void
    {
        $progress = BudgetProgress::of(Money::of($limit, 'EUR'), Money::of($spent, 'EUR'));

        self::assertSame($remaining, (string) $progress->remaining->getAmount());
        self::assertSame($percent, $progress->percent);
        self::assertSame($spent, (string) $progress->spent->getAmount());
    }

    /** @return iterable<string, array{string, string, string, int}> */
    public static function cases(): iterable
    {
        yield 'nada gasto' => ['300.00', '0.00', '300.00', 0];
        yield 'metade' => ['300.00', '150.00', '150.00', 50];
        yield 'arredonda para baixo' => ['300.00', '299.99', '0.01', 99];
        yield 'exatamente o limite' => ['300.00', '300.00', '0.00', 100];
        yield 'excedido' => ['300.00', '323.00', '-23.00', 107];
        yield 'muito excedido' => ['10.00', '1000.00', '-990.00', 10000];
    }

    public function testCurrenciesMustMatch(): void
    {
        $this->expectException(\Brick\Money\Exception\MoneyMismatchException::class);
        BudgetProgress::of(Money::of('10.00', 'EUR'), Money::of('1.00', 'USD'));
    }

    public function testPercentNeverOverflows(): void
    {
        $progress = BudgetProgress::of(Money::of('0.01', 'EUR'), Money::of('999999999999999', 'EUR'));

        self::assertSame(999999, $progress->percent);
    }
}
