<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\Transaction;
use Symfony\Component\Uid\Uuid;

/**
 * Campos que o cliente nunca controla (id, dono, estado, datas de auditoria...): a API ignora-os
 * ou recusa o pedido, mas nunca os aplica. Os DTOs só têm os campos que o cliente pode mandar.
 */
final class MassAssignmentTest extends SecurityTestCase
{
    private const string FORGED_ID = '01890000-0000-7000-8000-000000000000';

    /** @return array<string, mixed> campos de servidor que um atacante tentaria forçar */
    private static function forged(User $victim): array
    {
        return [
            'id' => self::FORGED_ID,
            'userId' => $victim->getId()->toRfc4122(),
            'user' => $victim->getId()->toRfc4122(),
            'ownerId' => $victim->getId()->toRfc4122(),
            'createdAt' => '2000-01-01T00:00:00+00:00',
        ];
    }

    /** Ignorado (2xx) ou recusado (4xx de validação), nunca um erro do servidor. */
    private function assertIgnoredOrRejected(): void
    {
        self::assertContains($this->client->getResponse()->getStatusCode(), [200, 201, 400, 422], (string) $this->client->getResponse()->getContent());
    }

    public function testCreateAccountIgnoresServerControlledFields(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();

        $this->send($bob, 'POST', '/api/v1/accounts', [
            'name' => 'Conta forjada', 'type' => 'CHECKING', 'openingBalance' => '0.00', 'openingDate' => '2026-12-01',
            ...self::forged($alice), 'archived' => true, 'archivedAt' => '2000-01-01T00:00:00+00:00', 'balance' => '1000000.00',
        ]);

        $this->assertIgnoredOrRejected();
        $account = self::em()->getRepository(Account::class)->findOneBy(['name' => 'Conta forjada']);
        self::assertNotNull($account, 'Com os campos ignorados, a conta é criada.');
        self::assertNotSame(self::FORGED_ID, $account->getId()->toRfc4122());
        self::assertTrue($account->getOwnerId()->equals($bob->getId()));
        self::assertFalse($account->isArchived());
        self::assertSame('0.00', self::json($this->client)['balance']);
    }

    public function testCreateTransactionIgnoresStatusReversalAndFingerprint(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();
        $account = $this->account($bob)['id'];
        $aliceTransaction = $this->transaction($alice)['id'];

        $this->send($bob, 'POST', '/api/v1/transactions', [
            'type' => 'EXPENSE', 'accountId' => $account, 'categoryId' => $this->category($bob)['id'], 'amount' => '5.00', 'date' => '2026-12-01',
            ...self::forged($alice), 'status' => 'REVERSED', 'reversalOfId' => $aliceTransaction, 'importFingerprint' => 'forged',
            'recurrenceRuleId' => self::FORGED_ID, 'transferId' => self::FORGED_ID,
        ]);

        $this->assertIgnoredOrRejected();
        $id = self::json($this->client)['id'];
        self::assertIsString($id);
        self::em()->clear();
        $transaction = self::em()->find(Transaction::class, Uuid::fromString($id));
        self::assertNotNull($transaction);
        self::assertNotSame(self::FORGED_ID, $id);
        self::assertTrue($transaction->getOwnerId()->equals($bob->getId()));
        self::assertSame('CONFIRMED', $transaction->getStatus()->value);
        self::assertNull($transaction->getReversalOf());
        self::assertNull($transaction->getImportFingerprint());
        self::assertNull($transaction->getRecurrenceRule());
        self::assertNull($transaction->getTransfer());
        // a transação da Alice continua por estornar
        $this->send($alice, 'GET', '/api/v1/transactions/'.$aliceTransaction);
        self::assertSame('CONFIRMED', self::json($this->client)['status']);
    }

    public function testUpdateTransactionCannotChangeStatusOrOwner(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();
        $id = $this->transaction($bob)['id'];

        $this->send($bob, 'PATCH', '/api/v1/transactions/'.$id, ['description' => 'Nova', ...self::forged($alice), 'status' => 'REVERSED', 'type' => 'INCOME']);

        $this->assertIgnoredOrRejected();
        $this->send($bob, 'GET', '/api/v1/transactions/'.$id);
        self::assertSame(['CONFIRMED', 'EXPENSE'], [self::json($this->client)['status'], self::json($this->client)['type']]);
        $this->send($alice, 'GET', '/api/v1/transactions/'.$id);
        self::assertResponseStatusCodeSame(404);
    }

    public function testCreateTransferIgnoresStatusAndOwner(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();

        $this->send($bob, 'POST', '/api/v1/transfers', [
            'fromAccountId' => $this->account($bob)['id'], 'toAccountId' => $this->account($bob)['id'], 'amount' => '10.00', 'date' => '2026-12-01',
            ...self::forged($alice), 'status' => 'REVERSED', 'reversalOfId' => self::FORGED_ID,
        ]);

        $this->assertIgnoredOrRejected();
        $transfer = self::json($this->client);
        self::assertNotSame(self::FORGED_ID, $transfer['id']);
        self::assertSame('CONFIRMED', $transfer['status']);
        self::assertIsString($transfer['id']);
        $this->send($alice, 'GET', '/api/v1/transfers/'.$transfer['id']);
        self::assertResponseStatusCodeSame(404);
    }

    public function testCreateBudgetIgnoresSpendingAndOwner(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();

        $this->send($bob, 'POST', '/api/v1/budgets', [
            'categoryId' => $this->category($bob)['id'], 'month' => '2026-12', 'limit' => '100.00',
            ...self::forged($alice), 'spent' => '99.00', 'currency' => 'USD',
        ]);

        $this->assertIgnoredOrRejected();
        $budget = self::json($this->client);
        self::assertNotSame(self::FORGED_ID, $budget['id']);
        self::assertSame(['0.00', 'EUR'], [$budget['spent'], $budget['currency']]);
        self::assertIsString($budget['id']);
        $this->send($alice, 'GET', '/api/v1/budgets/'.$budget['id']);
        self::assertResponseStatusCodeSame(404);
    }

    public function testCreateGoalIgnoresStatusAndProgress(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();

        $this->send($bob, 'POST', '/api/v1/savings-goals', [
            'name' => 'Férias', 'targetAmount' => '1000.00',
            ...self::forged($alice), 'status' => 'ACHIEVED', 'contributed' => '1000.00',
        ]);

        $this->assertIgnoredOrRejected();
        $goal = self::json($this->client);
        self::assertNotSame(self::FORGED_ID, $goal['id']);
        self::assertSame(['ACTIVE', '0.00'], [$goal['status'], $goal['contributed']]);
    }

    public function testPatchMeCannotChangeEmailRolesVerificationOrPassword(): void
    {
        $bob = $this->createUser();
        $email = $bob->getEmail();
        $passwordHash = $bob->getPassword();

        $this->send($bob, 'PATCH', '/api/v1/me', [
            'timezone' => 'Europe/Madrid',
            'email' => 'attacker@example.test', 'roles' => ['ROLE_ADMIN'], 'emailVerifiedAt' => '2026-01-01T00:00:00+00:00',
            'emailVerified' => true, 'password' => 'nova-palavra-passe-123', 'passwordHash' => 'x', 'status' => 'ADMIN', 'id' => self::FORGED_ID,
        ]);

        $this->assertIgnoredOrRejected();
        self::em()->clear();
        $reloaded = self::em()->find(User::class, $bob->getId());
        self::assertNotNull($reloaded);
        self::assertSame($email, $reloaded->getEmail());
        self::assertSame(['ROLE_USER'], $reloaded->getRoles());
        self::assertFalse($reloaded->isEmailVerified());
        self::assertSame($passwordHash, $reloaded->getPassword());
        self::assertTrue($reloaded->getId()->equals($bob->getId()));
    }
}
