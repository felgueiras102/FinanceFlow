<?php

declare(strict_types=1);

namespace App\Tests\Import\Domain;

use App\Import\Domain\Fingerprint;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Uid\Uuid;

final class FingerprintTest extends TestCase
{
    public function testSameMovementWithDifferentCaseAccentsAndSpaces(): void
    {
        $account = Uuid::v7();
        $date = new \DateTimeImmutable('2026-12-01');

        $a = Fingerprint::of($account, $date, '-45.20', 'Supermercado  Continente');
        self::assertSame($a, Fingerprint::of($account, $date, '-45.20', ' SUPERMERCADO continente '));
        self::assertSame(Fingerprint::of($account, $date, '1850.00', 'Salário'), Fingerprint::of($account, $date, '1850.00', 'SALARIO'));
        self::assertMatchesRegularExpression('/^[0-9a-f]{64}$/', $a);
    }

    public function testAnyOtherFieldChangesTheFingerprint(): void
    {
        $account = Uuid::v7();
        $date = new \DateTimeImmutable('2026-12-01');
        $a = Fingerprint::of($account, $date, '-45.20', 'Continente');

        self::assertNotSame($a, Fingerprint::of(Uuid::v7(), $date, '-45.20', 'Continente'));
        self::assertNotSame($a, Fingerprint::of($account, new \DateTimeImmutable('2026-12-02'), '-45.20', 'Continente'));
        self::assertNotSame($a, Fingerprint::of($account, $date, '45.20', 'Continente'));
        self::assertNotSame($a, Fingerprint::of($account, $date, '-45.20', 'Pingo Doce'));
    }
}
