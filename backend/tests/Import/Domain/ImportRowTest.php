<?php

declare(strict_types=1);

namespace App\Tests\Import\Domain;

use App\Identity\Domain\User;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ImportRowStatus;
use App\Import\Domain\ParsedRow;
use App\Import\Domain\RowError;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use Brick\Money\Money;
use PHPUnit\Framework\TestCase;

final class ImportRowTest extends TestCase
{
    private User $user;
    private ImportBatch $batch;

    protected function setUp(): void
    {
        $this->user = new User('row@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $account = new Account($this->user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $this->batch = new ImportBatch($this->user, $account, 'extrato.csv', 'UTF-8', ';', 3, new \DateTimeImmutable());
    }

    /** @param numeric-string $amount */
    private function valid(string $amount = '-45.20'): ImportRow
    {
        return ImportRow::parsed($this->batch, $this->batch->getAccount()->getId(), 2, ['x'], ParsedRow::valid(new \DateTimeImmutable('2026-12-01'), $amount, 'Continente'));
    }

    private function duplicate(): ImportRow
    {
        $row = $this->valid();
        // the DuplicateDetector does this in SQL
        (new \ReflectionProperty(ImportRow::class, 'status'))->setValue($row, ImportRowStatus::DUPLICATE);
        (new \ReflectionProperty(ImportRow::class, 'errorCode'))->setValue($row, RowError::ALREADY_IMPORTED);

        return $row;
    }

    public function testValidRowHasAFingerprint(): void
    {
        $row = $this->valid();

        self::assertSame(ImportRowStatus::VALID, $row->getStatus());
        self::assertSame(64, \strlen((string) $row->getFingerprint()));
    }

    public function testInvalidRowCannotBeForcedNorSkipped(): void
    {
        $row = ImportRow::parsed($this->batch, $this->batch->getAccount()->getId(), 2, ['x'], ParsedRow::invalid(RowError::INVALID_DATE, 'X', '32/12/2026'));

        self::assertSame(ImportRowStatus::INVALID, $row->getStatus());
        self::assertNull($row->getFingerprint());
        foreach (['force', 'skip', 'unforce'] as $action) {
            try {
                $row->$action();
                self::fail("$action was allowed.");
            } catch (\DomainException) {
                self::assertSame(ImportRowStatus::INVALID, $row->getStatus());
            }
        }
    }

    public function testForceAndUnforceADuplicate(): void
    {
        $row = $this->duplicate();

        $row->force();
        self::assertSame(ImportRowStatus::VALID, $row->getStatus());
        self::assertTrue($row->isForced());

        $row->unforce();
        self::assertSame(ImportRowStatus::DUPLICATE, $row->getStatus());
        self::assertFalse($row->isForced());
    }

    public function testSkipAndBringBack(): void
    {
        $valid = $this->valid();
        $valid->skip();
        self::assertSame(ImportRowStatus::SKIPPED, $valid->getStatus());
        $valid->force();
        self::assertSame(ImportRowStatus::VALID, $valid->getStatus());
        self::assertFalse($valid->isForced(), 'it was never a duplicate');

        $duplicate = $this->duplicate();
        $duplicate->skip();
        $duplicate->force();
        self::assertTrue($duplicate->isForced());
    }

    public function testUnforceNeedsAForcedRow(): void
    {
        $this->expectException(\DomainException::class);
        $this->valid()->unforce();
    }

    public function testChooseCategory(): void
    {
        $expense = new Category($this->user, 'Supermercado', CategoryKind::EXPENSE);
        $income = new Category($this->user, 'Salário', CategoryKind::INCOME);
        $row = $this->valid();

        $row->chooseCategory($expense);
        self::assertSame($expense, $row->getCategory());
        self::assertFalse($row->isCategorySuggested());

        try {
            $row->chooseCategory($income);
            self::fail('An income category was accepted for an expense.');
        } catch (\DomainException $e) {
            self::assertSame('Category kind does not match the amount.', $e->getMessage());
        }

        $expense->archive();
        $this->expectExceptionMessage('Category is archived.');
        $row->chooseCategory($expense);
    }
}
