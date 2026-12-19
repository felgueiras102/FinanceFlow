<?php

declare(strict_types=1);

namespace App\Tests\Reporting\Domain;

use App\Reporting\Domain\PercentShare;
use Brick\Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PercentShareTest extends TestCase
{
    #[DataProvider('shares')]
    public function testOf(string $part, string $total, string $expected): void
    {
        self::assertSame($expected, PercentShare::of(Money::of($part, 'EUR'), Money::of($total, 'EUR')));
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function shares(): iterable
    {
        yield 'dois terços' => ['300', '450', '66.7'];
        yield 'arredonda para cima' => ['250', '450', '55.6'];   // 55.55…
        yield 'arredonda para baixo' => ['100', '300', '33.3'];  // 33.33…
        yield 'meio arredonda para cima' => ['1', '2000', '0.1'];   // 0.05
        yield 'tudo' => ['450', '450', '100.0'];
        yield 'parte zero' => ['0', '450', '0.0'];
        yield 'total zero' => ['0', '0', '0.0'];
    }
}
