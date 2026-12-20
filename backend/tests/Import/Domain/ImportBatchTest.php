<?php

declare(strict_types=1);

namespace App\Tests\Import\Domain;

use App\Identity\Domain\User;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportNotEditable;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use Brick\Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ImportBatchTest extends TestCase
{
    private static function batch(string $filename = 'extrato.csv', string $createdAt = '2026-12-01 10:00:00'): ImportBatch
    {
        $user = new User('batch@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $account = new Account($user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));

        return new ImportBatch($user, $account, $filename, 'UTF-8', ';', 1, new \DateTimeImmutable($createdAt, new \DateTimeZone('UTC')));
    }

    #[DataProvider('filenames')]
    public function testFilenameIsSafeToShow(string $client, string $shown): void
    {
        self::assertSame($shown, self::batch($client)->getFilename());
    }

    /** @return iterable<array{string, string}> */
    public static function filenames(): iterable
    {
        yield ['extrato dezembro.csv', 'extrato dezembro.csv'];
        yield ['../../etc/extrato.csv', 'extrato.csv'];
        yield ['C:\\Users\\ana\\extrato.csv', 'extrato.csv'];
        yield ["fatura\u{202E}vsc.exe", 'faturavsc.exe'];
        yield ["linha\r\nnova.csv", 'linhanova.csv'];
        yield ["latin\xE9.csv", 'latin?.csv'];
        yield ["\u{200B}", 'import.csv'];
        yield ['..', 'import.csv'];
    }

    public function testChangesAreRefusedAfter24Hours(): void
    {
        $batch = self::batch();

        $batch->assertNotExpired(new \DateTimeImmutable('2026-12-02 09:59:59', new \DateTimeZone('UTC')));
        // the same instant in another time zone
        $batch->assertNotExpired(new \DateTimeImmutable('2026-12-02 10:59:59', new \DateTimeZone('Europe/Paris')));

        try {
            $batch->assertNotExpired(new \DateTimeImmutable('2026-12-02 10:00:00', new \DateTimeZone('UTC')));
            self::fail('A batch of 24 hours was accepted.');
        } catch (ImportNotEditable $e) {
            self::assertSame(['IMPORT_EXPIRED', 'This import has expired.'], [$e->problemCode, $e->getMessage()]);
        }
    }
}
