<?php

declare(strict_types=1);

namespace App\Tests\Import\Application;

use App\Identity\Domain\User;
use App\Import\Application\ExpireImportBatches;
use App\Import\Application\ImportBatchExpirer;
use App\Import\Application\MappingInput;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ParsedRow;
use App\Import\Infrastructure\ImportFiles;
use App\Ledger\Application\Recurrence\GenerateRecurringTransactions;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Shared\Infrastructure\Scheduler\DefaultSchedule;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\Scheduler\Generator\MessageContext;
use Symfony\Component\Uid\Uuid;

final class ImportBatchExpirerTest extends KernelTestCase
{
    private EntityManagerInterface $em;
    private Connection $conn;
    private string $dir;
    private User $user;
    private Account $account;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->conn = self::getContainer()->get(Connection::class);
        // a temporary folder, so that the test never deletes files of the other tests
        $this->dir = sys_get_temp_dir().'/imports-'.bin2hex(random_bytes(4));
        (new Filesystem())->mkdir($this->dir);

        $this->user = new User('expire-'.bin2hex(random_bytes(4)).'@example.test', 'UTC', 'pt-PT', 'EUR');
        $this->user->setPasswordHash('irrelevant');
        $this->account = new Account($this->user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $this->em->persist($this->user);
        $this->em->persist($this->account);
    }

    protected function tearDown(): void
    {
        (new Filesystem())->remove($this->dir);
        parent::tearDown();
    }

    private function batch(\DateTimeImmutable $createdAt, bool $validated = false, bool $confirmed = false, bool $withFile = true): ImportBatch
    {
        $batch = new ImportBatch($this->user, $this->account, 'extrato.csv', 'UTF-8', ';', 1, $createdAt);
        $this->em->persist($batch);
        if ($validated || $confirmed) {
            $batch->applyMapping((new MappingInput(dateColumn: 0, descriptionColumn: 1, amountColumn: 2))->toArray());
            $this->em->persist(ImportRow::parsed($batch, $this->account->getId(), 1, [], ParsedRow::valid($createdAt, '-1.00', 'Café')));
            $batch->markValidated(1, 1, 0, 0);
        }
        if ($confirmed) {
            $batch->markConfirmed(0, $createdAt);
        }
        $this->em->flush();
        if ($withFile) {
            touch($this->dir.'/'.$batch->getId()->toRfc4122().'.csv');
        }

        return $batch;
    }

    private function statusOf(ImportBatch $batch): mixed
    {
        return $this->conn->fetchOne('SELECT status FROM import_batch WHERE id = ?', [$batch->getId()->toRfc4122()]);
    }

    public function testOnlyUnconfirmedBatchesOlderThan24HoursExpire(): void
    {
        $clock = new MockClock('2026-12-01 10:00:00', 'UTC');
        $oldUploaded = $this->batch($clock->now());
        $oldValidated = $this->batch($clock->now(), validated: true);
        $oldWithoutFile = $this->batch($clock->now(), withFile: false);
        $confirmed = $this->batch($clock->now(), confirmed: true);
        $clock->modify('+23 hours');
        $recent = $this->batch($clock->now());
        // now: 25 hours after the old batches, 2 hours after the recent one
        $clock->modify('+2 hours');

        $expired = $this->expirer($clock)->run();

        self::assertSame(3, $expired);
        foreach ([$oldUploaded, $oldValidated, $oldWithoutFile] as $batch) {
            self::assertSame('EXPIRED', $this->statusOf($batch));
            self::assertFileDoesNotExist($this->dir.'/'.$batch->getId()->toRfc4122().'.csv');
        }
        self::assertSame(0, $this->conn->fetchOne('SELECT COUNT(*) FROM import_row WHERE batch_id = ?', [$oldValidated->getId()->toRfc4122()]), 'the rows are deleted');
        self::assertSame('CONFIRMED', $this->statusOf($confirmed));
        self::assertFileExists($this->dir.'/'.$confirmed->getId()->toRfc4122().'.csv');
        self::assertSame(1, $this->conn->fetchOne('SELECT COUNT(*) FROM import_row WHERE batch_id = ?', [$confirmed->getId()->toRfc4122()]));
        self::assertSame('UPLOADED', $this->statusOf($recent));
        self::assertFileExists($this->dir.'/'.$recent->getId()->toRfc4122().'.csv');

        self::assertSame(0, $this->expirer($clock)->run(), 'a second run finds nothing');

        self::assertSame([0, 0, 0, 0, 0], array_map(static fn (mixed $n): int => is_numeric($n) ? (int) $n : -1, array_values((array) $this->conn->fetchAssociative(
            'SELECT valid_rows, invalid_rows, duplicate_rows, skipped_rows, imported_rows FROM import_batch WHERE id = ?', [$oldValidated->getId()->toRfc4122()]))),
            'the counters match the deleted rows');
        self::assertSame(3, $this->conn->fetchOne("SELECT COUNT(*) FROM audit_event WHERE action = 'import.expired' AND user_id = ?", [$this->user->getId()->toRfc4122()]));
    }

    public function testExpiryRunsEveryHourOnTheDefaultSchedule(): void
    {
        $messages = [];
        foreach ((new DefaultSchedule())->getSchedule()->getRecurringMessages() as $recurring) {
            foreach ($recurring->getMessages(new MessageContext('default', $recurring->getId(), $recurring->getTrigger(), new \DateTimeImmutable())) as $message) {
                $messages[] = $message::class;
            }
        }

        self::assertSame([GenerateRecurringTransactions::class, ExpireImportBatches::class], $messages);
    }

    public function testSweepDeletesOldFilesThatNoOpenBatchNeeds(): void
    {
        $clock = new MockClock('2026-12-01 10:00:00', 'UTC');
        $open = $this->batch($clock->now());
        $confirmed = $this->batch($clock->now(), confirmed: true);
        $orphan = Uuid::v7()->toRfc4122();
        $recentOrphan = Uuid::v7()->toRfc4122();
        $old = $clock->now()->modify('-2 days')->getTimestamp();
        foreach ([$open->getId()->toRfc4122(), $confirmed->getId()->toRfc4122(), $orphan] as $id) {
            touch("$this->dir/$id.csv", $old);
        }
        touch("$this->dir/$recentOrphan.csv", $clock->now()->getTimestamp());

        self::assertSame(0, $this->expirer($clock)->run());

        self::assertFileExists("$this->dir/{$open->getId()->toRfc4122()}.csv", 'the batch is less than 24 hours old');
        self::assertFileDoesNotExist("$this->dir/{$confirmed->getId()->toRfc4122()}.csv", 'a deletion that failed on confirmation');
        self::assertFileDoesNotExist("$this->dir/$orphan.csv", 'an upload whose batch was never saved');
        self::assertFileExists("$this->dir/$recentOrphan.csv", 'may belong to an upload in progress');
    }

    private function expirer(MockClock $clock): ImportBatchExpirer
    {
        return new ImportBatchExpirer($this->em, $clock, new ImportFiles($this->dir, new NullLogger()));
    }
}
