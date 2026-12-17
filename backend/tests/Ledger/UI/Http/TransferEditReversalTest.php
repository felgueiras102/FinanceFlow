<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Transfer\ReverseTransfer;
use App\Ledger\Application\Transfer\UpdateTransfer;
use App\Ledger\Application\Transfer\UpdateTransferInput;
use App\Ledger\Domain\TransactionType;
use App\Tests\Ledger\UI\Http\Fixtures\FailingLegListener;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Events;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Uid\Uuid;

final class TransferEditReversalTest extends LedgerTestCase
{
    private static function uri(string $id): string
    {
        return '/api/v1/transfers/'.$id;
    }

    /** @return list<mixed> as alterações registadas na auditoria da transferência, por ordem */
    private static function audited(string $action, string $id): array
    {
        $rows = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            "SELECT changes FROM audit_event WHERE action = ? AND resource_type = 'transfer' AND resource_id = ? ORDER BY id", [$action, $id]);

        return array_map(static function (mixed $row): mixed {
            self::assertIsString($row);

            return json_decode($row, true, flags: \JSON_THROW_ON_ERROR);
        }, $rows);
    }

    /** @return list<array{string, string, string, string}> tipo, valor, data e estado de cada perna, lidos da BD */
    private static function legRows(string $transferId): array
    {
        /** @var list<array{string, string, string, string}> $rows */
        $rows = self::getContainer()->get(Connection::class)->fetchAllNumeric(
            'SELECT type, amount::numeric(19, 2)::text, transaction_date::text, status FROM transaction WHERE transfer_id = ? ORDER BY type DESC', [$transferId]);

        return $rows;
    }

    private function balanceOf(KernelBrowser $client, User $user, string $accountId): mixed
    {
        $this->requestAs($client, $user, 'GET', '/api/v1/accounts/'.$accountId);

        return self::json($client)['balance'];
    }

    public function testEditUpdatesBothLegsAndIsAudited(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);
        $b = $this->createAccount($client, $alice);
        $id = $this->createTransfer($client, $alice, $a, $b, ['description' => 'Poupança']);

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['amount' => '80', 'date' => '2026-03-12', 'description' => ' Poupança de março ']);

        self::assertResponseStatusCodeSame(200);
        $updated = self::json($client);
        self::assertSame(['80.00', '2026-03-12', 'Poupança de março'], [$updated['amount'], $updated['date'], $updated['description']]);
        self::assertSame([
            ['TRANSFER_OUT', '80.00', '2026-03-12', 'CONFIRMED'],
            ['TRANSFER_IN', '80.00', '2026-03-12', 'CONFIRMED'],
        ], self::legRows($id));
        foreach ($this->legsOf($client, $alice, $id) as $leg) {
            $this->requestAs($client, $alice, 'GET', '/api/v1/transactions/'.$leg);
            self::assertSame('Poupança de março', self::json($client)['description']);
        }
        self::assertSame([[
            'amount' => ['from' => '100.00', 'to' => '80.00'],
            'date' => ['from' => '2026-03-10', 'to' => '2026-03-12'],
            'description' => ['from' => 'Poupança', 'to' => 'Poupança de março'],
        ]], self::audited('transfer.updated', $id));
        self::assertSame(['-80.00', '80.00'], [$this->balanceOf($client, $alice, $a), $this->balanceOf($client, $alice, $b)]);
    }

    public function testAuditsOnlyWhatChanged(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        // os mesmos valores, mesmo escritos de outra forma, não são uma alteração
        foreach ([[], ['amount' => '100', 'date' => '2026-03-10', 'description' => ' ']] as $payload) {
            $this->requestAs($client, $alice, 'PATCH', self::uri($id), $payload);
            self::assertResponseStatusCodeSame(200);
        }
        self::assertSame([], self::audited('transfer.updated', $id));

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), ['amount' => '100.01']);
        self::assertSame([['amount' => ['from' => '100.00', 'to' => '100.01']]], self::audited('transfer.updated', $id));
    }

    /** @param array<string, string> $payload */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadChangesNothing(array $payload): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        $this->requestAs($client, $alice, 'PATCH', self::uri($id), $payload);

        self::assertResponseStatusCodeSame(422);
        self::assertSame([['TRANSFER_OUT', '100.00', '2026-03-10', 'CONFIRMED'], ['TRANSFER_IN', '100.00', '2026-03-10', 'CONFIRMED']], self::legRows($id));
        self::assertSame([], self::audited('transfer.updated', $id));
    }

    /** @return iterable<string, array{array<string, string>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'zero amount' => [['amount' => '0']];
        yield 'too many decimals' => [['amount' => '1.234']];
        yield 'empty date' => [['date' => '']];
        yield 'invalid date' => [['date' => '2026-02-30']];
        yield 'description too long' => [['description' => str_repeat('a', 256)]];
        yield 'change of account' => [['toAccountId' => '0193b5b0-0000-7000-8000-000000000000']];
    }

    public function testEditIsAtomic(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        $container = self::getContainer();
        $em = $container->get(EntityManagerInterface::class);
        $user = $em->find(User::class, $alice->getId());
        self::assertNotNull($user);
        $em->getEventManager()->addEventListener([Events::postUpdate], new FailingLegListener(TransactionType::TRANSFER_IN));

        try {
            $container->get(UpdateTransfer::class)($user, Uuid::fromString($id), new UpdateTransferInput(amount: '80.00'));
            self::fail('Expected the simulated failure.');
        } catch (\RuntimeException) {
        }

        $conn = $container->get(Connection::class);
        self::assertSame('100.00', $conn->fetchOne('SELECT amount::numeric(19, 2)::text FROM transfer WHERE id = ?', [$id]));
        self::assertSame([['TRANSFER_OUT', '100.00', '2026-03-10', 'CONFIRMED'], ['TRANSFER_IN', '100.00', '2026-03-10', 'CONFIRMED']], self::legRows($id));
        self::assertSame([], self::audited('transfer.updated', $id));
    }

    public function testReversalRestoresBothBalancesAndHappensOnlyOnce(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice, ['openingBalance' => '1000.00']);
        $b = $this->createAccount($client, $alice);
        $id = $this->createTransfer($client, $alice, $a, $b, ['amount' => '300.00', 'description' => 'Poupança']);
        self::assertSame(['700.00', '300.00'], [$this->balanceOf($client, $alice, $a), $this->balanceOf($client, $alice, $b)]);

        $this->requestAs($client, $alice, 'POST', self::uri($id).'/reversal');

        self::assertResponseStatusCodeSame(201);
        $reversal = self::json($client);
        self::assertIsString($reversal['id']);
        $today = (new \DateTimeImmutable('today', new \DateTimeZone('Europe/Lisbon')))->format('Y-m-d');
        self::assertSame(
            [$b, $a, '300.00', $today, 'Estorno: Poupança', 'CONFIRMED', $id],
            [$reversal['fromAccountId'], $reversal['toAccountId'], $reversal['amount'], $reversal['date'], $reversal['description'], $reversal['status'], $reversal['reversalOfId']],
        );
        self::assertSame(['1000.00', '0.00'], [$this->balanceOf($client, $alice, $a), $this->balanceOf($client, $alice, $b)]);

        $this->requestAs($client, $alice, 'GET', self::uri($id));
        self::assertSame('REVERSED', self::json($client)['status']);
        self::assertSame([['TRANSFER_OUT', '300.00', '2026-03-10', 'REVERSED'], ['TRANSFER_IN', '300.00', '2026-03-10', 'REVERSED']], self::legRows($id));
        self::assertSame([['TRANSFER_OUT', '300.00', $today, 'CONFIRMED'], ['TRANSFER_IN', '300.00', $today, 'CONFIRMED']], self::legRows($reversal['id']));
        self::assertSame([['reversalId' => $reversal['id']]], self::audited('transfer.reversed', $id));

        $this->requestAs($client, $alice, 'POST', self::uri($id).'/reversal');
        self::assertProblem($client, 409, 'Transfer is already reversed.');
        self::assertSame(['1000.00', '0.00'], [$this->balanceOf($client, $alice, $a), $this->balanceOf($client, $alice, $b)]);
        self::assertCount(1, self::audited('transfer.reversed', $id));
    }

    public function testReversedTransfersAndReversalsAreLocked(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));
        $this->requestAs($client, $alice, 'POST', self::uri($id).'/reversal');
        $reversal = self::json($client)['id'];
        self::assertIsString($reversal);

        $this->requestAs($client, $alice, 'POST', self::uri($reversal).'/reversal');
        self::assertProblem($client, 422, 'A reversal cannot be reversed.');

        foreach ([$id => 'Reversed transfers cannot be edited.', $reversal => 'Reversals cannot be edited.'] as $transfer => $detail) {
            $this->requestAs($client, $alice, 'PATCH', self::uri($transfer), ['amount' => '1.00']);
            self::assertProblem($client, 422, $detail);
            self::assertSame([], self::audited('transfer.updated', $transfer));
        }
    }

    public function testReversalWorksWithArchivedAccounts(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);
        $b = $this->createAccount($client, $alice);
        $id = $this->createTransfer($client, $alice, $a, $b);
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$a/archive");
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$b/archive");

        $this->requestAs($client, $alice, 'POST', self::uri($id).'/reversal');

        self::assertResponseStatusCodeSame(201);
        self::assertSame(['0.00', '0.00'], [$this->balanceOf($client, $alice, $a), $this->balanceOf($client, $alice, $b)]);
    }

    public function testReversalIsAtomic(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        $container = self::getContainer();
        $em = $container->get(EntityManagerInterface::class);
        $user = $em->find(User::class, $alice->getId());
        self::assertNotNull($user);
        $em->getEventManager()->addEventListener([Events::postPersist], new FailingLegListener(TransactionType::TRANSFER_IN));

        try {
            $container->get(ReverseTransfer::class)($user, Uuid::fromString($id));
            self::fail('Expected the simulated failure.');
        } catch (\RuntimeException) {
        }

        $conn = $container->get(Connection::class);
        self::assertSame('CONFIRMED', $conn->fetchOne('SELECT status FROM transfer WHERE id = ?', [$id]));
        self::assertSame(0, $conn->fetchOne('SELECT COUNT(*) FROM transfer WHERE reversal_of_id = ?', [$id]));
        self::assertSame([['TRANSFER_OUT', '100.00', '2026-03-10', 'CONFIRMED'], ['TRANSFER_IN', '100.00', '2026-03-10', 'CONFIRMED']], self::legRows($id));
        self::assertSame(2, $conn->fetchOne("SELECT COUNT(*) FROM transaction WHERE user_id = ? AND type IN ('TRANSFER_IN', 'TRANSFER_OUT')", [$alice->getId()->toRfc4122()]));
        self::assertSame([], self::audited('transfer.reversed', $id));
    }

    public function testOtherUserCannotEditOrReverse(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        $this->assertNotVisibleToOtherUser($client, 'PATCH', self::uri($id), ['amount' => '1.00']);
        $this->assertNotVisibleToOtherUser($client, 'POST', self::uri($id).'/reversal');

        $this->requestAs($client, $alice, 'GET', self::uri($id));
        self::assertSame(['100.00', 'CONFIRMED'], [self::json($client)['amount'], self::json($client)['status']]);
        self::assertSame([], self::audited('transfer.updated', $id));
    }

    public function testDatabaseRejectsASecondReversal(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);
        $b = $this->createAccount($client, $alice);
        $id = $this->createTransfer($client, $alice, $a, $b);
        $other = $this->createTransfer($client, $alice, $a, $b);
        $this->requestAs($client, $alice, 'POST', self::uri($id).'/reversal');

        $this->expectException(UniqueConstraintViolationException::class);
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE transfer SET reversal_of_id = ? WHERE id = ?', [$id, $other]);
    }
}
