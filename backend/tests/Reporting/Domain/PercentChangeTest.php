<?php

declare(strict_types=1);

namespace App\Tests\Reporting\Domain;

use App\Reporting\Domain\PercentChange;
use Brick\Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PercentChangeTest extends TestCase
{
    #[DataProvider('changes')]
    public function testBetween(string $previous, string $current, ?string $expected): void
    {
        self::assertSame($expected, PercentChange::between(Money::of($previous, 'EUR'), Money::of($current, 'EUR')));
    }

    /** @return iterable<string, array{string, string, ?string}> */
    public static function changes(): iterable
    {
        yield 'subida' => ['1000', '1200', '20.0'];
        yield 'subida de 50%' => ['300', '450', '50.0'];
        yield 'arredonda a 1 casa' => ['700', '750', '7.1'];
        yield 'meio arredonda para cima' => ['2000', '2001', '0.1'];   // 0.05
        yield 'descida' => ['200', '150', '-25.0'];
        yield 'igual' => ['100', '100', '0.0'];
        yield 'anterior zero' => ['0', '100', null];
        yield 'ambos zero' => ['0', '0', null];
        yield 'sobre o valor com sinal' => ['-100', '50', '-150.0'];
    }
}
