<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Integration;

use App\Identity\Domain\User;
use App\Ledger\Infrastructure\AccountBalances;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\DBAL\Exception\DriverException;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Uuid;

/**
 * Duas transações de base de dados em simultâneo sobre a mesma conta de origem.
 *
 * Precisa de commits reais vistos por outra ligação, por isso não usa o rollback do dama:
 * abre duas ligações próprias (fora do driver estático do dama), cria os dados com elas e
 * apaga-os no tearDown.
 *
 * O saldo é calculado e não há uma linha de saldo a atualizar, por isso as duas transferências
 * não se bloqueiam. Se um dia houver uma regra de "saldo insuficiente", será preciso serializar
 * com SELECT ... FOR UPDATE na conta de origem, e este teste passa a verificar isso.
 */
#[Group('concurrency')]
final class ConcurrentTransfersTest extends KernelTestCase
{
    private Connection $c1;
    private Connection $c2;
    private string $userId;
    private string $from;
    private string $to;

    protected function setUp(): void
    {
        self::bootKernel();
        /** @var array{dbname?: string, host?: string, port?: int, user?: string, password?: string, serverVersion?: string, charset?: string} $app */
        $app = self::getContainer()->get(Connection::class)->getParams();
        // os DELETE do tearDown nunca podem correr fora da base de dados de teste
        self::assertStringEndsWith('_test', $app['dbname'] ?? '');
        // só os parâmetros da ligação: sem o driver estático do dama, cada uma é uma sessão nova
        $params = ['driver' => 'pdo_pgsql', ...array_intersect_key($app, array_flip(['dbname', 'host', 'port', 'user', 'password', 'serverVersion', 'charset']))];
        $this->c1 = DriverManager::getConnection($params);
        $this->c2 = DriverManager::getConnection($params);
        foreach ([$this->c1, $this->c2] as $conn) {
            // um bloqueio inesperado falha o teste em vez de o pendurar
            $conn->executeStatement("SET lock_timeout = '2s'");
        }

        $this->userId = Uuid::v7()->toRfc4122();
        $this->c1->insert('app_user', [
            'id' => $this->userId, 'email' => "concurrency-{$this->userId}@example.test", 'password_hash' => 'x',
            'status' => 'ACTIVE', 'timezone' => 'Europe/Lisbon', 'locale' => 'pt-PT', 'base_currency' => 'EUR',
            'created_at' => '2026-01-01 00:00:00',
        ]);
        $this->from = $this->insertAccount('1000.00');
        $this->to = $this->insertAccount('0.00');
    }

    protected function tearDown(): void
    {
        foreach ([$this->c1, $this->c2] as $conn) {
            if ($conn->isTransactionActive()) {
                $conn->rollBack();
            }
        }
        // por ordem de dependências
        foreach (['transaction', 'transfer', 'account'] as $table) {
            $this->c1->executeStatement("DELETE FROM $table WHERE user_id = ?", [$this->userId]);
        }
        $this->c1->executeStatement('DELETE FROM app_user WHERE id = ?', [$this->userId]);
        $this->c1->close();
        $this->c2->close();
        parent::tearDown();
    }

    public function testAFailedTransferLeavesNoOrphanLegs(): void
    {
        $this->c1->beginTransaction();
        $this->c2->beginTransaction();

        // intercalado: cada uma insere a transferência e a 1.ª perna, depois a 1.ª acaba
        $t1 = $this->insertTransfer($this->c1, '100.00');
        $t2 = $this->insertTransfer($this->c2, '40.00');
        $this->insertLeg($this->c1, $t1, $this->from, 'TRANSFER_OUT', '100.00');
        $this->insertLeg($this->c2, $t2, $this->from, 'TRANSFER_OUT', '40.00');
        $this->insertLeg($this->c1, $t1, $this->to, 'TRANSFER_IN', '100.00');
        $this->c1->commit();
        $this->c2->rollBack();   // a 2.ª falha a meio

        self::assertSame(1, $this->countRows('SELECT COUNT(*) FROM transfer WHERE user_id = ?'));
        self::assertSame(2, $this->countRows('SELECT COUNT(*) FROM transaction WHERE user_id = ?'));
        self::assertSame(0, $this->countRows(
            'SELECT COUNT(*) FROM transfer tr WHERE tr.user_id = ? AND (SELECT COUNT(*) FROM transaction t WHERE t.transfer_id = tr.id) <> 2'));
        self::assertSame(['900.00', '100.00'], $this->balances());
    }

    public function testTwoCommittedTransfersBothCountAndKeepTheTotal(): void
    {
        $this->c1->beginTransaction();
        $this->c2->beginTransaction();

        $t1 = $this->insertTransfer($this->c1, '100.00');
        $t2 = $this->insertTransfer($this->c2, '40.00');
        $this->insertLeg($this->c1, $t1, $this->from, 'TRANSFER_OUT', '100.00');
        $this->insertLeg($this->c2, $t2, $this->from, 'TRANSFER_OUT', '40.00');
        // antes do commit, uma não vê a outra
        self::assertSame(1, $this->countRows('SELECT COUNT(*) FROM transfer WHERE user_id = ?'));
        $this->insertLeg($this->c2, $t2, $this->to, 'TRANSFER_IN', '40.00');
        $this->insertLeg($this->c1, $t1, $this->to, 'TRANSFER_IN', '100.00');
        $this->c2->commit();
        $this->c1->commit();

        self::assertSame(2, $this->countRows('SELECT COUNT(*) FROM transfer WHERE user_id = ?'));
        self::assertSame(4, $this->countRows('SELECT COUNT(*) FROM transaction WHERE user_id = ?'));
        self::assertSame(['860.00', '140.00'], $this->balances());
    }

    public function testTheDatabaseRejectsALegWithoutTransfer(): void
    {
        $this->expectException(DriverException::class);   // CHECK chk_transaction_transfer_leg
        $this->c1->insert('transaction', $this->legRow(null, $this->from, 'TRANSFER_OUT', '10.00'));
    }

    /** @return list<string> os saldos de origem e destino, lidos pelo AccountBalances da aplicação */
    private function balances(): array
    {
        $user = self::getContainer()->get('doctrine.orm.entity_manager')->find(User::class, Uuid::fromString($this->userId));
        self::assertNotNull($user);
        $balances = self::getContainer()->get(AccountBalances::class)->forUser($user);
        $total = self::getContainer()->get(AccountBalances::class)->totalFor($user);
        self::assertSame('1000.00', (string) $total->getAmount(), 'as transferências não mudam o total');

        return [(string) $balances[$this->from]->getAmount(), (string) $balances[$this->to]->getAmount()];
    }

    private function countRows(string $sql): int
    {
        $count = $this->c1->fetchOne($sql, [$this->userId]);
        self::assertIsInt($count);

        return $count;
    }

    private function insertAccount(string $openingBalance): string
    {
        $id = Uuid::v7()->toRfc4122();
        $this->c1->insert('account', [
            'id' => $id, 'user_id' => $this->userId, 'name' => 'Conta', 'type' => 'CHECKING', 'opening_balance' => $openingBalance,
            'opening_date' => '2026-01-01', 'currency' => 'EUR', 'archived' => 'false', 'created_at' => '2026-01-01 00:00:00',
        ]);

        return $id;
    }

    private function insertTransfer(Connection $conn, string $amount): string
    {
        $id = Uuid::v7()->toRfc4122();
        $conn->insert('transfer', [
            'id' => $id, 'user_id' => $this->userId, 'from_account_id' => $this->from, 'to_account_id' => $this->to,
            'amount' => $amount, 'currency' => 'EUR', 'transfer_date' => '2026-03-10', 'description' => '',
            'status' => 'CONFIRMED', 'created_at' => '2026-03-10 00:00:00',
        ]);

        return $id;
    }

    private function insertLeg(Connection $conn, string $transferId, string $accountId, string $type, string $amount): void
    {
        $conn->insert('transaction', $this->legRow($transferId, $accountId, $type, $amount));
    }

    /** @return array<string, string|null> */
    private function legRow(?string $transferId, string $accountId, string $type, string $amount): array
    {
        return [
            'id' => Uuid::v7()->toRfc4122(), 'user_id' => $this->userId, 'account_id' => $accountId, 'transfer_id' => $transferId,
            'type' => $type, 'amount' => $amount, 'currency' => 'EUR', 'transaction_date' => '2026-03-10', 'description' => '',
            'status' => 'CONFIRMED', 'created_at' => '2026-03-10 00:00:00',
        ];
    }
}
