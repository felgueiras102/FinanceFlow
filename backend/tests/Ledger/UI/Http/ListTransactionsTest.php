<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class ListTransactionsTest extends LedgerTestCase
{
    private const URI = '/api/v1/transactions';

    /**
     * @param array<string, int|string> $query
     *
     * @return array{items: list<array<string, string>>, page: int, limit: int, total: int, net: string}
     */
    private function listAs(KernelBrowser $client, User $user, array $query = []): array
    {
        $this->requestAs($client, $user, 'GET', self::URI.'?'.http_build_query($query));
        self::assertResponseIsSuccessful();
        /** @var array{items: list<array<string, string>>, page: int, limit: int, total: int, net: string} $page */
        $page = self::json($client);

        return $page;
    }

    /**
     * @param array<string, int|string> $query
     * @param list<string>              $expectedIds sem ordem
     */
    private function assertFinds(KernelBrowser $client, User $user, array $query, array $expectedIds): void
    {
        $page = $this->listAs($client, $user, $query);
        self::assertEqualsCanonicalizing($expectedIds, array_column($page['items'], 'id'));
        self::assertSame(\count($expectedIds), $page['total']);
    }

    public function testDefaultsAndItemFormat(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        self::assertSame(['items' => [], 'page' => 1, 'limit' => 25, 'total' => 0, 'net' => '0.00'], $this->listAs($client, $alice));

        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));
        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$id);
        $transaction = self::json($client);

        $page = $this->listAs($client, $alice);
        self::assertSame(['items' => [$transaction], 'page' => 1, 'limit' => 25, 'total' => 1], array_diff_key($page, ['net' => true]));
    }

    public function testFiltersByAccountAndType(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $first = $this->createAccount($client, $alice);
        $second = $this->createAccount($client, $alice);
        $home = $this->createCategory($client, $alice, 'Casa');
        $salary = $this->createCategory($client, $alice, 'Salário', 'INCOME');
        $expense = $this->createExpense($client, $alice, $first, $home);
        $income = $this->createExpense($client, $alice, $first, $salary, ['type' => 'INCOME']);
        $other = $this->createExpense($client, $alice, $second, $home);

        $this->assertFinds($client, $alice, ['accountId' => $first], [$expense, $income]);
        $this->assertFinds($client, $alice, ['type' => 'INCOME'], [$income]);
        $this->assertFinds($client, $alice, ['type' => 'TRANSFER_IN'], []);
        $this->assertFinds($client, $alice, ['accountId' => $second, 'type' => 'EXPENSE'], [$other]);
    }

    public function testNetCoversEveryPageAndFollowsTheFilters(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $home = $this->createCategory($client, $alice, 'Casa');
        $salary = $this->createCategory($client, $alice, 'Salário', 'INCOME');
        $this->createExpense($client, $alice, $account, $home, ['amount' => '54.90']);
        $this->createExpense($client, $alice, $account, $home, ['amount' => '10.10']);
        $this->createExpense($client, $alice, $account, $salary, ['type' => 'INCOME', 'amount' => '1450.00']);

        // a página só tem uma transação; o saldo é das três
        self::assertSame('1385.00', $this->listAs($client, $alice, ['limit' => 1])['net']);
        self::assertSame('-65.00', $this->listAs($client, $alice, ['type' => 'EXPENSE'])['net']);
    }

    public function testParentCategoryIncludesSubcategories(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $home = $this->createCategory($client, $alice, 'Casa');
        $rent = $this->createCategory($client, $alice, 'Renda', parentId: $home);
        $power = $this->createCategory($client, $alice, 'Eletricidade', parentId: $home);
        $leisure = $this->createCategory($client, $alice, 'Lazer');
        [$inHome, $inRent, $inPower] = array_map(
            fn (string $category): string => $this->createExpense($client, $alice, $account, $category),
            [$home, $rent, $power, $leisure],
        );

        $this->assertFinds($client, $alice, ['categoryId' => $home], [$inHome, $inRent, $inPower]);
        $this->assertFinds($client, $alice, ['categoryId' => $rent], [$inRent]);
    }

    public function testDateLimitsAreInclusive(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        [$before, $first, $last, $after] = array_map(
            fn (string $date): string => $this->createExpense($client, $alice, $account, $category, ['date' => $date]),
            ['2026-02-28', '2026-03-01', '2026-03-31', '2026-04-01'],
        );

        $this->assertFinds($client, $alice, ['from' => '2026-03-01', 'to' => '2026-03-31'], [$first, $last]);
        $this->assertFinds($client, $alice, ['from' => '2026-03-31'], [$last, $after]);
        $this->assertFinds($client, $alice, ['to' => '2026-03-01'], [$before, $first]);
    }

    public function testTextSearchIgnoresCaseAndAccentsAndTreatsWildcardsLiterally(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        [$super, $percent, $underscore, $backslash, $zero] = array_map(
            fn (string $description): string => $this->createExpense($client, $alice, $account, $category, ['description' => $description]),
            ['SUPERMERCADO Água', 'Desconto de 5%', 'a_b', 'c\d', 'Saldo 0'],
        );

        $this->assertFinds($client, $alice, ['q' => 'super'], [$super]);
        $this->assertFinds($client, $alice, ['q' => 'água'], [$super]);
        // os extratos dos bancos vêm muitas vezes sem acentos, e ao contrário
        $this->assertFinds($client, $alice, ['q' => 'agua'], [$super]);
        $this->assertFinds($client, $alice, ['q' => 'ÁGUA'], [$super]);
        $this->assertFinds($client, $alice, ['q' => 'supérmercado'], [$super]);
        $this->assertFinds($client, $alice, ['q' => '%'], [$percent]);
        $this->assertFinds($client, $alice, ['q' => '_'], [$underscore]);
        $this->assertFinds($client, $alice, ['q' => '\\'], [$backslash]);
        $this->assertFinds($client, $alice, ['q' => '0'], [$zero]);
        self::assertSame(5, $this->listAs($client, $alice, ['q' => ''])['total']);
    }

    public function testSorting(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        foreach (['9.00' => '2026-03-02', '100.00' => '2026-03-01', '20.00' => '2026-03-03'] as $amount => $date) {
            $this->createExpense($client, $alice, $account, $category, ['amount' => $amount, 'date' => $date]);
        }

        foreach ([
            [[], ['20.00', '9.00', '100.00']],
            [['direction' => 'asc'], ['100.00', '9.00', '20.00']],
            [['sort' => 'amount'], ['100.00', '20.00', '9.00']],
            [['sort' => 'amount', 'direction' => 'asc'], ['9.00', '20.00', '100.00']],
        ] as [$query, $amounts]) {
            self::assertSame($amounts, array_column($this->listAs($client, $alice, $query)['items'], 'amount'));
        }
    }

    public function testPagesDoNotRepeatItems(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $ids = [];
        for ($i = 0; $i < 30; ++$i) {   // todas com a mesma data: só o desempate fixa a ordem
            $ids[] = $this->createExpense($client, $alice, $account, $category);
        }

        $first = $this->listAs($client, $alice, ['limit' => 25]);
        $second = $this->listAs($client, $alice, ['limit' => 25, 'page' => 2]);

        self::assertCount(25, $first['items']);
        self::assertCount(5, $second['items']);
        self::assertSame([2, 25, 30], [$second['page'], $second['limit'], $second['total']]);
        self::assertEqualsCanonicalizing($ids, array_column([...$first['items'], ...$second['items']], 'id'));

        $beyond = $this->listAs($client, $alice, ['page' => 3]);
        self::assertSame([], $beyond['items']);
        self::assertSame(30, $beyond['total']);
    }

    #[DataProvider('invalidQueries')]
    public function testInvalidQueryReturns422(string $field, string $value): void
    {
        $client = static::createClient();

        $this->requestAs($client, $this->createUser(), 'GET', self::URI.'?'.http_build_query([$field => $value]));

        self::assertProblem($client, 422, 'The request contains invalid fields.');
        $errors = self::json($client)['errors'];
        self::assertIsArray($errors);
        self::assertSame([$field], array_keys($errors));
    }

    /** @return iterable<string, array{string, string}> */
    public static function invalidQueries(): iterable
    {
        yield 'sort outside the allowlist' => ['sort', 'description'];
        yield 'sort with SQL' => ['sort', 'amount; DROP TABLE transaction'];
        yield 'direction' => ['direction', 'sideways'];
        yield 'limit too high' => ['limit', '101'];
        yield 'limit zero' => ['limit', '0'];
        yield 'page zero' => ['page', '0'];
        yield 'page not a number' => ['page', 'abc'];
        yield 'page that overflows the offset' => ['page', (string) \PHP_INT_MAX];
        yield 'account' => ['accountId', 'abc'];
        yield 'category' => ['categoryId', 'abc'];
        yield 'type' => ['type', 'OTHER'];
        yield 'from' => ['from', '2026-02-30'];
        yield 'to' => ['to', 'yesterday'];
        yield 'text too long' => ['q', str_repeat('a', 101)];
    }

    public function testATransferIsOneRowWithoutFiltersAndKnowsTheOtherAccount(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $main = $this->createAccount($client, $alice);
        $savings = $this->createAccount($client, $alice);
        $this->createTransfer($client, $alice, $main, $savings, ['amount' => '300.00']);

        // sem filtros, só a perna de saída: "Conta à ordem → Poupança"
        $page = $this->listAs($client, $alice);
        self::assertSame(1, $page['total']);
        self::assertSame(['TRANSFER_OUT', $main, $savings], [$page['items'][0]['type'], $page['items'][0]['accountId'], $page['items'][0]['counterpartAccountId']]);
        // o saldo do período continua a contar as duas pernas
        self::assertSame('0.00', $page['net']);

        // numa conta, a perna dessa conta, com a outra conta
        $page = $this->listAs($client, $alice, ['accountId' => $savings]);
        self::assertSame(['TRANSFER_IN', $savings, $main], [$page['items'][0]['type'], $page['items'][0]['accountId'], $page['items'][0]['counterpartAccountId']]);
        self::assertSame('300.00', $page['net']);
        self::assertSame(1, $this->listAs($client, $alice, ['type' => 'TRANSFER_IN'])['total']);
    }

    public function testNeverReturnsDataOfAnotherUser(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->createExpense($client, $alice, $account, $category, ['description' => 'Supermercado']);
        $own = $this->createExpense($client, $bob, $this->createAccount($client, $bob), $this->createCategory($client, $bob, 'Casa'));

        $this->assertFinds($client, $bob, [], [$own]);
        foreach ([['accountId' => $account], ['categoryId' => $category], ['q' => 'super']] as $query) {
            $this->assertFinds($client, $bob, $query, []);
        }
        $this->assertFinds($client, $bob, ['type' => 'EXPENSE', 'from' => '2026-03-01', 'to' => '2026-03-01'], [$own]);
    }

    public function testRequiresLogin(): void
    {
        $client = static::createClient();
        $client->request('GET', self::URI);

        self::assertResponseStatusCodeSame(401);
    }

    /** A original e a compensatória têm tipos diferentes: com o filtro de tipo só uma delas entrava na soma. */
    public function testNetIgnoresReversalsWhenFilteredByType(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $home = $this->createCategory($client, $alice, 'Casa');
        $this->createExpense($client, $alice, $account, $home, ['amount' => '10.00']);
        $reversed = $this->createExpense($client, $alice, $account, $home, ['amount' => '18.00']);
        $this->requestAs($client, $alice, 'POST', "/api/v1/transactions/$reversed/reversal");
        self::assertResponseStatusCodeSame(201);

        self::assertSame('-10.00', $this->listAs($client, $alice)['net']);
        self::assertSame('-10.00', $this->listAs($client, $alice, ['type' => 'EXPENSE'])['net']);
        self::assertSame('0.00', $this->listAs($client, $alice, ['type' => 'INCOME'])['net']);
    }
}
