<?php

declare(strict_types=1);

namespace App\Tests\Import\Application;

use App\Import\Application\PtNumberParser;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PtNumberParserTest extends TestCase
{
    /** @param ','|'.'|null $separator */
    #[DataProvider('cases')]
    public function testParse(string $raw, ?string $separator, ?string $expected): void
    {
        self::assertSame($expected, PtNumberParser::parse($raw, $separator));
    }

    /** @return iterable<string, array{string, ','|'.'|null, ?string}> */
    public static function cases(): iterable
    {
        yield 'thousands and decimals' => ['1.234,56', null, '1234.56'];
        yield 'negative, one decimal' => ['-12,3', null, '-12.30'];
        yield 'english decimal' => ['1234.56', null, '1234.56'];
        yield 'euro sign' => ['12 €', null, '12.00'];
        yield 'non-breaking space' => ["1\u{00A0}234,56 €", null, '1234.56'];
        yield 'ambiguous with comma separator' => ['1.234', ',', '1234.00'];
        yield 'english thousands' => ['1,234.50', '.', '1234.50'];
        yield 'plus sign' => ['+5', null, '5.00'];
        yield 'many thousands groups' => ['1.000.000,00', ',', '1000000.00'];
        yield 'space groups' => ['1 234,56', ',', '1234.56'];
        yield 'sign before a space' => ['- 12,30', ',', '-12.30'];
        yield 'no grouping, many digits' => ['1234567,89', ',', '1234567.89'];
        yield 'more than 2 decimals is not rounded' => ['0,125', ',', null];
        yield 'comma decimal with dot mapping' => ['12,50', '.', null];
        yield 'dot decimal with comma mapping' => ['1234.56', ',', null];
        yield 'thousands with dot mapping' => ['1.234', '.', null];
        yield 'group of 2 digits' => ['12.34,56', null, null];
        yield 'group of 4 digits' => ['1.2345,00', ',', null];
        yield 'mixed groups' => ['1.234 567,00', ',', null];
        yield 'last separator is the decimal' => ['1,234.50', null, '1234.50'];
        yield 'zero' => ['0,00', ',', '0.00'];
        yield 'text' => ['abc', null, null];
        yield 'two decimal separators' => ['1,2,3', ',', null];
        yield 'empty' => ['', null, null];
        yield 'only a sign' => ['-', null, null];
        yield 'too many digits' => ['1234567890123456', '.', null];
        yield 'trailing newline' => ["12,30\n", ',', '12.30'];
    }
}
