<?php

declare(strict_types=1);

namespace App\Tests\Export\Application;

use App\Export\Application\CsvSafe;
use PHPUnit\Framework\TestCase;

final class CsvSafeTest extends TestCase
{
    public function testNeutralisesFormulas(): void
    {
        self::assertSame("'=HYPERLINK(\"http://x\")", CsvSafe::cell('=HYPERLINK("http://x")'));
        self::assertSame("'+351 912", CsvSafe::cell('+351 912'));
        self::assertSame("'-2+3", CsvSafe::cell('-2+3'));
        self::assertSame("'@SUM(A1)", CsvSafe::cell('@SUM(A1)'));
        self::assertSame("'\tx", CsvSafe::cell("\tx"));
        self::assertSame("'\rx", CsvSafe::cell("\rx"));
        self::assertSame("'\nx", CsvSafe::cell("\nx"));
        self::assertSame("' =1+1", CsvSafe::cell(' =1+1'));
        self::assertSame("'\u{00A0}@x", CsvSafe::cell("\u{00A0}@x"));
    }

    public function testKeepsPlainText(): void
    {
        self::assertSame('Supermercado', CsvSafe::cell('Supermercado'));
        self::assertSame('a=b', CsvSafe::cell('a=b'));
        self::assertSame('', CsvSafe::cell(''));
    }
}
