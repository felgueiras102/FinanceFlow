<?php

declare(strict_types=1);

namespace App\Tests\Goals\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** allocated / available / warning em GET /accounts e GET /accounts/{id}. */
final class AccountAllocationsTest extends LedgerTestCase
{
    private function createGoal(KernelBrowser $client, User $owner, string $target): string
    {
        $this->requestAs($client, $owner, 'POST', '/api/v1/savings-goals', ['name' => 'Objetivo', 'targetAmount' => $target]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    private function contribute(KernelBrowser $client, User $owner, string $goalId, string $accountId, string $amount): void
    {
        $this->requestAs($client, $owner, 'POST', "/api/v1/savings-goals/$goalId/contributions", ['accountId' => $accountId, 'amount' => $amount, 'date' => '2026-12-13']);
        self::assertResponseStatusCodeSame(201);
    }

    /** @return array{balance: mixed, allocated: mixed, available: mixed, warning: mixed} da lista e do detalhe, que têm de coincidir */
    private function allocationOf(KernelBrowser $client, User $owner, string $accountId): array
    {
        $this->requestAs($client, $owner, 'GET', '/api/v1/accounts');
        self::assertResponseIsSuccessful();
        $fromList = null;
        foreach (self::json($client) as $account) {
            self::assertIsArray($account);
            if ($account['id'] === $accountId) {
                $fromList = ['balance' => $account['balance'], 'allocated' => $account['allocated'], 'available' => $account['available'], 'warning' => $account['warning']];
            }
        }
        self::assertNotNull($fromList, 'A conta não está na lista.');

        $this->requestAs($client, $owner, 'GET', "/api/v1/accounts/$accountId");
        $account = self::json($client);
        self::assertSame($fromList, ['balance' => $account['balance'], 'allocated' => $account['allocated'], 'available' => $account['available'], 'warning' => $account['warning']]);

        return $fromList;
    }

    public function testOverAllocatedAccountShowsAWarningUntilTheGoalIsCancelled(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingBalance' => '100.00']);
        $goal = $this->createGoal($client, $alice, '500.00');

        $this->contribute($client, $alice, $goal, $account, '150.00');

        self::assertSame(['balance' => '100.00', 'allocated' => '150.00', 'available' => '-50.00', 'warning' => true], $this->allocationOf($client, $alice, $account));

        // cancelar liberta o dinheiro
        $this->requestAs($client, $alice, 'DELETE', "/api/v1/savings-goals/$goal");
        self::assertResponseStatusCodeSame(204);
        self::assertSame(['balance' => '100.00', 'allocated' => '0.00', 'available' => '100.00', 'warning' => false], $this->allocationOf($client, $alice, $account));
    }

    public function testNegativeBalanceWithNothingReservedIsNotAWarning(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        // um cartão de crédito em dívida, sem contribuições para objetivos
        $card = $this->createAccount($client, $alice, ['name' => 'Cartão', 'openingBalance' => '-200.00']);

        self::assertSame(['balance' => '-200.00', 'allocated' => '0.00', 'available' => '-200.00', 'warning' => false], $this->allocationOf($client, $alice, $card));
    }

    public function testAchievedGoalsStillCount(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingBalance' => '100.00']);
        $goal = $this->createGoal($client, $alice, '150.00');

        $this->contribute($client, $alice, $goal, $account, '150.00');
        $this->requestAs($client, $alice, 'GET', "/api/v1/savings-goals/$goal");
        self::assertSame('ACHIEVED', self::json($client)['status']);

        self::assertSame(['balance' => '100.00', 'allocated' => '150.00', 'available' => '-50.00', 'warning' => true], $this->allocationOf($client, $alice, $account));
    }

    public function testAllocationsAreSummedPerAccountAcrossGoals(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $main = $this->createAccount($client, $alice, ['name' => 'Principal', 'openingBalance' => '1000.00']);
        $other = $this->createAccount($client, $alice, ['name' => 'Outra', 'openingBalance' => '40.00']);
        $untouched = $this->createAccount($client, $alice, ['name' => 'Sem alocações', 'openingBalance' => '75.50']);
        $first = $this->createGoal($client, $alice, '500.00');
        $second = $this->createGoal($client, $alice, '500.00');
        $this->contribute($client, $alice, $first, $main, '100.10');
        $this->contribute($client, $alice, $second, $main, '200.00');
        $this->contribute($client, $alice, $second, $other, '40.00');

        self::assertSame(['balance' => '1000.00', 'allocated' => '300.10', 'available' => '699.90', 'warning' => false], $this->allocationOf($client, $alice, $main));
        // exatamente o saldo: available 0 não é aviso
        self::assertSame(['balance' => '40.00', 'allocated' => '40.00', 'available' => '0.00', 'warning' => false], $this->allocationOf($client, $alice, $other));
        self::assertSame(['balance' => '75.50', 'allocated' => '0.00', 'available' => '75.50', 'warning' => false], $this->allocationOf($client, $alice, $untouched));
    }

    public function testAvailableUsesTheCurrentBalanceAndTheWarningDoesNotBlockSpending(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingBalance' => '200.00']);
        $goal = $this->createGoal($client, $alice, '500.00');
        $this->contribute($client, $alice, $goal, $account, '150.00');

        // gastar mais do que o disponível é permitido (só aviso)
        $this->createExpense($client, $alice, $account, $this->createCategory($client, $alice, 'Casa'), ['amount' => '80.00']);

        self::assertSame(['balance' => '120.00', 'allocated' => '150.00', 'available' => '-30.00', 'warning' => true], $this->allocationOf($client, $alice, $account));
    }

    public function testContributionsOfAnotherUserDoNotAppear(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $aliceAccount = $this->createAccount($client, $alice, ['openingBalance' => '100.00']);
        $bobAccount = $this->createAccount($client, $bob, ['openingBalance' => '100.00']);
        $this->contribute($client, $bob, $this->createGoal($client, $bob, '500.00'), $bobAccount, '90.00');

        self::assertSame(['balance' => '100.00', 'allocated' => '0.00', 'available' => '100.00', 'warning' => false], $this->allocationOf($client, $alice, $aliceAccount));
        self::assertSame(['balance' => '100.00', 'allocated' => '90.00', 'available' => '10.00', 'warning' => false], $this->allocationOf($client, $bob, $bobAccount));
    }
}
