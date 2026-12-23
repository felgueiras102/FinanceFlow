<?php

declare(strict_types=1);

namespace App\Tests\Goals\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class SavingsGoalApiTest extends LedgerTestCase
{
    private const string URI = '/api/v1/savings-goals';

    /** @param array<string, mixed> $overrides */
    private function createGoal(KernelBrowser $client, User $owner, array $overrides = []): string
    {
        $this->requestAs($client, $owner, 'POST', self::URI, ['name' => 'Férias', 'targetAmount' => '200.00', ...$overrides]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    /** @param array<string, mixed> $overrides */
    private function contribute(KernelBrowser $client, User $owner, string $goalId, string $accountId, string $amount, array $overrides = []): void
    {
        $this->requestAs($client, $owner, 'POST', self::URI."/$goalId/contributions", ['accountId' => $accountId, 'amount' => $amount, 'date' => '2026-12-13', ...$overrides]);
    }

    public function testCreateAndShow(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'POST', self::URI, ['name' => ' Fundo de emergência ', 'targetAmount' => '3000', 'targetDate' => '2027-12-31']);

        self::assertResponseStatusCodeSame(201);
        $goal = self::json($client);
        self::assertIsString($goal['id']);
        self::assertSame([
            'id' => $goal['id'],
            'name' => 'Fundo de emergência',
            'targetAmount' => '3000.00',
            'currency' => 'EUR',
            'targetDate' => '2027-12-31',
            'status' => 'ACTIVE',
            'contributed' => '0.00',
            'remaining' => '3000.00',
            'progressPercent' => 0,
            'contributions' => [],
        ], $goal);

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$goal['id']);
        self::assertResponseIsSuccessful();
        self::assertSame($goal, self::json($client));
    }

    public function testContributionsUpdateProgressUntilAchievedAndDoNotCreateTransactions(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['name' => 'Poupança', 'openingBalance' => '500.00']);
        $id = $this->createGoal($client, $alice);

        $this->contribute($client, $alice, $id, $account, '150.00', ['note' => ' Subsídio ']);
        self::assertResponseStatusCodeSame(201);
        $goal = self::json($client);
        self::assertSame(['150.00', '50.00', 75, 'ACTIVE'], [$goal['contributed'], $goal['remaining'], $goal['progressPercent'], $goal['status']]);
        self::assertIsArray($goal['contributions']);
        self::assertIsArray($goal['contributions'][0]);
        self::assertIsString($goal['contributions'][0]['id']);
        self::assertSame([
            'id' => $goal['contributions'][0]['id'],
            'accountId' => $account,
            'accountName' => 'Poupança',
            'amount' => '150.00',
            'date' => '2026-12-13',
            'note' => 'Subsídio',
        ], $goal['contributions'][0]);

        $this->contribute($client, $alice, $id, $account, '50', ['date' => '2026-12-01']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['200.00', '0.00', 100, 'ACHIEVED'], [self::json($client)['contributed'], self::json($client)['remaining'], self::json($client)['progressPercent'], self::json($client)['status']]);
        // pela data da contribuição
        self::assertSame(['50.00', '150.00'], array_column((array) self::json($client)['contributions'], 'amount'));

        $this->contribute($client, $alice, $id, $account, '10.00');
        self::assertProblem($client, 409, 'Goal is not active.');

        // alocação virtual: o saldo e as transações da conta não mudam
        $this->requestAs($client, $alice, 'GET', "/api/v1/accounts/$account");
        self::assertSame(['500.00', 0], [self::json($client)['balance'], self::json($client)['transactionCount']]);
    }

    /** @param array<string, string> $payload */
    #[DataProvider('invalidContributions')]
    public function testInvalidContributionIsRejected(array $payload, ?string $field): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $id = $this->createGoal($client, $alice);

        $this->requestAs($client, $alice, 'POST', self::URI."/$id/contributions", ['accountId' => $account, 'amount' => '10.00', 'date' => '2026-12-13', ...$payload]);

        self::assertResponseStatusCodeSame(422);
        if (null !== $field) {
            self::assertIsArray(self::json($client)['errors']);
            self::assertArrayHasKey($field, self::json($client)['errors']);
        }
        $this->requestAs($client, $alice, 'GET', self::URI."/$id");
        self::assertSame('0.00', self::json($client)['contributed']);
    }

    /** @return iterable<string, array{array<string, string>, ?string}> */
    public static function invalidContributions(): iterable
    {
        yield 'negativo' => [['amount' => '-5'], 'amount'];
        yield 'zero' => [['amount' => '0'], null];   // MoneyFactory: regra de negócio, sem "errors"
        yield 'casas a mais para EUR' => [['amount' => '1.234'], null];
        yield 'data inválida' => [['date' => '2026-13-01'], 'date'];
        yield 'conta inválida' => [['accountId' => 'abc'], 'accountId'];
    }

    public function testArchivedAccountIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$account/archive");
        $id = $this->createGoal($client, $alice);

        $this->contribute($client, $alice, $id, $account, '10.00');

        self::assertProblem($client, 422, 'Account is archived.');
    }

    public function testAccountOfAnotherUserIsNotFoundAndTheGoalIsUnchanged(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bobAccount = $this->createAccount($client, $this->createUser());
        $id = $this->createGoal($client, $alice);

        $this->contribute($client, $alice, $id, $bobAccount, '10.00');

        self::assertProblem($client, 404, 'Account not found.');
        $this->requestAs($client, $alice, 'GET', self::URI."/$id");
        self::assertSame(['0.00', []], [self::json($client)['contributed'], self::json($client)['contributions']]);
    }

    public function testOtherUserCannotSeeOrChangeTheGoal(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createGoal($client, $alice);

        $this->assertNotVisibleToOtherUser($client, 'GET', self::URI."/$id");
        $this->assertNotVisibleToOtherUser($client, 'PATCH', self::URI."/$id", ['name' => 'Roubado']);
        $this->assertNotVisibleToOtherUser($client, 'DELETE', self::URI."/$id");
        $bob = $this->createUser();
        $this->contribute($client, $bob, $id, $this->createAccount($client, $bob), '10.00');
        self::assertProblem($client, 404, 'Savings goal not found.');

        $this->requestAs($client, $this->createUser(), 'GET', self::URI.'?includeCancelled=true');
        self::assertSame([], self::json($client));

        $this->requestAs($client, $alice, 'GET', self::URI."/$id");
        self::assertResponseIsSuccessful();
        self::assertSame(['Férias', 'ACTIVE', '0.00'], [self::json($client)['name'], self::json($client)['status'], self::json($client)['contributed']]);
    }

    public function testPatchChangesOnlyTheSentFields(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $id = $this->createGoal($client, $alice, ['targetDate' => '2027-07-01']);
        $this->contribute($client, $alice, $id, $account, '60.00');

        $this->requestAs($client, $alice, 'PATCH', self::URI."/$id", ['name' => 'Viagem']);
        self::assertResponseIsSuccessful();
        self::assertSame(['Viagem', '200.00', '2027-07-01'], [self::json($client)['name'], self::json($client)['targetAmount'], self::json($client)['targetDate']]);

        // baixar o alvo abaixo do contribuído torna o objetivo alcançado; subir reativa-o
        $this->requestAs($client, $alice, 'PATCH', self::URI."/$id", ['targetAmount' => '50']);
        self::assertSame(['ACHIEVED', 120, '0.00'], [self::json($client)['status'], self::json($client)['progressPercent'], self::json($client)['remaining']]);
        $this->requestAs($client, $alice, 'PATCH', self::URI."/$id", ['targetAmount' => '600.00', 'targetDate' => null]);
        self::assertSame(['ACTIVE', 10, null], [self::json($client)['status'], self::json($client)['progressPercent'], self::json($client)['targetDate']]);

        foreach ([['targetAmount' => '0'], ['targetAmount' => '-1'], ['name' => ' '], ['status' => 'ACHIEVED'], ['currency' => 'USD']] as $payload) {
            $this->requestAs($client, $alice, 'PATCH', self::URI."/$id", $payload);
            self::assertResponseStatusCodeSame(422, (string) json_encode($payload));
        }
        $this->requestAs($client, $alice, 'GET', self::URI."/$id");
        self::assertSame(['Viagem', '600.00', 'ACTIVE'], [self::json($client)['name'], self::json($client)['targetAmount'], self::json($client)['status']]);
    }

    public function testDeleteCancelsAndKeepsTheHistory(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $kept = $this->createGoal($client, $alice, ['name' => 'Carro']);
        $id = $this->createGoal($client, $alice);
        $this->contribute($client, $alice, $id, $account, '20.00');

        $this->requestAs($client, $alice, 'DELETE', self::URI."/$id");
        self::assertResponseStatusCodeSame(204);
        $this->requestAs($client, $alice, 'DELETE', self::URI."/$id");
        self::assertResponseStatusCodeSame(204);

        $this->requestAs($client, $alice, 'GET', self::URI."/$id");
        self::assertSame(['CANCELLED', '20.00'], [self::json($client)['status'], self::json($client)['contributed']]);
        self::assertCount(1, (array) self::json($client)['contributions']);

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertSame([$kept], array_column(self::json($client), 'id'));
        $this->requestAs($client, $alice, 'GET', self::URI.'?includeCancelled=true');
        self::assertSame([$kept, $id], array_column(self::json($client), 'id'));

        $this->contribute($client, $alice, $id, $account, '10.00');
        self::assertProblem($client, 409, 'Goal is not active.');
        $this->requestAs($client, $alice, 'PATCH', self::URI."/$id", ['name' => 'Outro']);
        self::assertProblem($client, 409, 'Goal is cancelled.');
    }

    public function testListShowsTheProgressWithoutTheContributions(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $id = $this->createGoal($client, $alice);
        $this->contribute($client, $alice, $id, $account, '30.00');
        $this->contribute($client, $alice, $id, $account, '20.00');

        $this->requestAs($client, $alice, 'GET', self::URI);

        self::assertResponseIsSuccessful();
        self::assertSame([[
            'id' => $id,
            'name' => 'Férias',
            'targetAmount' => '200.00',
            'currency' => 'EUR',
            'targetDate' => null,
            'status' => 'ACTIVE',
            'contributed' => '50.00',
            'remaining' => '150.00',
            'progressPercent' => 25,
        ]], self::json($client));
    }

    /** @param array<string, mixed> $payload */
    #[DataProvider('invalidGoals')]
    public function testCreateValidation(array $payload): void
    {
        $client = static::createClient();

        $this->requestAs($client, $this->createUser(), 'POST', self::URI, ['name' => 'Férias', 'targetAmount' => '200.00', ...$payload]);

        self::assertResponseStatusCodeSame(422);
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function invalidGoals(): iterable
    {
        yield 'nome vazio' => [['name' => '  ']];
        yield 'nome longo' => [['name' => str_repeat('a', 101)]];
        yield 'alvo zero' => [['targetAmount' => '0']];
        yield 'alvo negativo' => [['targetAmount' => '-10']];
        yield 'data inválida' => [['targetDate' => '31-12-2027']];
    }

    public function testEmptyTargetDateReturns422(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $this->requestAs($client, $alice, 'POST', '/api/v1/savings-goals', ['name' => 'Férias', 'targetAmount' => '100.00', 'targetDate' => '']);
        self::assertResponseStatusCodeSame(422);

        $this->requestAs($client, $alice, 'POST', '/api/v1/savings-goals', ['name' => 'Férias', 'targetAmount' => '100.00', 'targetDate' => '2030-01-01']);
        $id = self::json($client)['id'];
        self::assertIsString($id);
        $this->requestAs($client, $alice, 'PATCH', "/api/v1/savings-goals/$id", ['targetDate' => '']);
        self::assertResponseStatusCodeSame(422);
    }

    /** As contas, os orçamentos e os objetivos ficam na moeda em que nasceram. */
    public function testBaseCurrencyIsLockedOnceThereIsAGoalABudgetOrAnAccount(): void
    {
        $client = static::createClient();
        $create = [
            'conta' => fn (User $user): string => $this->createAccount($client, $user),
            'orçamento' => function (User $user) use ($client): void {
                $category = $this->createCategory($client, $user, 'Casa');
                $this->requestAs($client, $user, 'POST', '/api/v1/budgets', ['categoryId' => $category, 'month' => '2026-12', 'limit' => '10.00']);
            },
            'objetivo' => fn (User $user) => $this->requestAs($client, $user, 'POST', '/api/v1/savings-goals', ['name' => 'Férias', 'targetAmount' => '100.00']),
        ];

        foreach ($create as $what => $make) {
            $user = $this->createUser();
            $make($user);
            self::assertResponseStatusCodeSame(201, $what);

            $this->requestAs($client, $user, 'PATCH', '/api/v1/me', ['baseCurrency' => 'USD']);
            self::assertResponseStatusCodeSame(422, $what);
            $this->requestAs($client, $user, 'GET', '/api/v1/me');
            self::assertFalse(self::json($client)['canChangeBaseCurrency'], $what);
        }
    }
}
