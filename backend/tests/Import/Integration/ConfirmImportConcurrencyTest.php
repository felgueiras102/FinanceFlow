<?php

declare(strict_types=1);

namespace App\Tests\Import\Integration;

use App\Identity\Domain\User;
use App\Import\Application\MappingInput;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ParsedRow;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use Brick\Money\Money;
use DAMA\DoctrineTestBundle\PHPUnit\SkipDatabaseRollback;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Process\Process;

/**
 * Several confirmations of the same batch at the same time import every row once.
 *
 * The confirmations run in separate processes (app:import:confirm), each with its own connection,
 * and only see committed data. So the dama rollback is off in this class: the test commits its
 * data and deletes it in tearDown.
 */
#[Group('concurrency')]
#[SkipDatabaseRollback]
final class ConfirmImportConcurrencyTest extends KernelTestCase
{
    private const int WORKERS = 4;
    private const int ROWS = 20;

    private Connection $conn;
    private ?string $userId = null;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->conn = self::getContainer()->get(Connection::class);
        /** @var array{dbname?: string} $params */
        $params = $this->conn->getParams();
        // the DELETEs in tearDown must never run outside the test database
        self::assertStringEndsWith('_test', $params['dbname'] ?? '');
    }

    protected function tearDown(): void
    {
        if (null !== $this->userId) {
            $this->conn->executeStatement('DELETE FROM import_row WHERE batch_id IN (SELECT id FROM import_batch WHERE user_id = ?)', [$this->userId]);
            // in the order of the foreign keys
            foreach (['import_batch', 'transaction', 'account', 'audit_event'] as $table) {
                $this->conn->executeStatement("DELETE FROM $table WHERE user_id = ?", [$this->userId]);
            }
            $this->conn->executeStatement('DELETE FROM app_user WHERE id = ?', [$this->userId]);
        }
        parent::tearDown();
    }

    public function testParallelConfirmationsImportEachRowOnce(): void
    {
        $batchId = $this->createValidatedBatch();

        $workers = [];
        for ($i = 0; $i < self::WORKERS; ++$i) {
            $workers[$i] = new Process(['php', 'bin/console', 'app:import:confirm', $batchId, '--env=test'], self::$kernel?->getProjectDir());
            $workers[$i]->start();
        }
        foreach ($workers as $worker) {
            $worker->wait();
            self::assertTrue($worker->isSuccessful(), $worker->getErrorOutput().$worker->getOutput());
            // every worker reports the same result, whether it did the work or found it done
            self::assertStringContainsString('CONFIRMED: '.self::ROWS.' transaction(s) imported.', $worker->getOutput());
        }

        self::assertSame(self::ROWS, $this->conn->fetchOne('SELECT COUNT(*) FROM transaction WHERE user_id = ? AND import_fingerprint IS NOT NULL', [$this->userId]));
        self::assertSame(self::ROWS, $this->conn->fetchOne(
            'SELECT COUNT(*) FROM import_row r JOIN transaction t ON t.id = r.transaction_id WHERE r.batch_id = ?', [$batchId]));
        self::assertSame(['CONFIRMED', self::ROWS], array_values((array) $this->conn->fetchAssociative(
            'SELECT status, imported_rows FROM import_batch WHERE id = ?', [$batchId])));
        self::assertSame(1, $this->conn->fetchOne("SELECT COUNT(*) FROM audit_event WHERE action = 'import.confirmed' AND user_id = ?", [$this->userId]));
    }

    /** @return string the batch id */
    private function createValidatedBatch(): string
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $user = new User('import-concurrency-'.bin2hex(random_bytes(4)).'@example.test', 'UTC', 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');
        $account = new Account($user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $batch = new ImportBatch($user, $account, 'extrato.csv', 'UTF-8', ';', self::ROWS, new \DateTimeImmutable());
        $batch->applyMapping((new MappingInput(dateColumn: 0, descriptionColumn: 1, amountColumn: 2))->toArray());
        foreach ([$user, $account, $batch] as $entity) {
            $em->persist($entity);
        }
        for ($n = 1; $n <= self::ROWS; ++$n) {
            $em->persist(ImportRow::parsed($batch, $account->getId(), $n, [], ParsedRow::valid(new \DateTimeImmutable('2026-12-01'), '-1.00', "Compra $n")));
        }
        $batch->markValidated(self::ROWS, self::ROWS, 0, 0);
        // without dama, this is a real commit: the workers see the data
        $em->flush();
        $this->userId = $user->getId()->toRfc4122();

        return $batch->getId()->toRfc4122();
    }
}
