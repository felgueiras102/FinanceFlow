<?php

declare(strict_types=1);

namespace App\Tests\Import\Domain;

use App\Import\Domain\MerchantKey;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class MerchantKeyTest extends TestCase
{
    #[DataProvider('descriptions')]
    public function testKey(string $description, string $expected): void
    {
        self::assertSame($expected, MerchantKey::of($description));
    }

    /** @return iterable<array{string, string}> */
    public static function descriptions(): iterable
    {
        yield ['COMPRA PINGO DOCE LISBOA', 'pingo doce'];
        yield ['Pingo Doce · compras da semana', 'pingo doce'];
        yield ['COMPRA 4821 FARMÁCIA CENTRAL', 'farmacia central'];
        yield ['TRF RENDA MARCO', 'renda'];
        yield ['EDP COMERCIAL DD', 'edp comercial'];
        yield ['PAG 12345', ''];
        yield ['', ''];
    }
}
