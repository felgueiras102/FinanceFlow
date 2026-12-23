<?php

declare(strict_types=1);

namespace App\Tests\Budgeting\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;

final class BudgetApiTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    /** @param array<string, mixed> $overrides */
    private function createBudget(KernelBrowser $client, User $owner, string $categoryId, array $overrides = []): string
    {
        $this->requestAs($client, $owner, 'POST', '/api/v1/budgets', ['categoryId' => $categoryId, 'month' => '2026-12', 'limit' => '300.00', ...$overrides]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    public function testCreateShowUpdateAndDelete(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Casa');

        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $category, 'month' => '2026-12', 'limit' => '300']);

        self::assertResponseStatusCodeSame(201);
        $budget = self::json($client);
        self::assertIsString($budget['id']);
        self::assertSame([
            'id' => $budget['id'],
            'categoryId' => $category,
            'categoryName' => 'Casa',
            'month' => '2026-12',
            'limit' => '300.00',
            'spent' => '0.00',
            'remaining' => '300.00',
            'percent' => 0,
            'currency' => 'EUR',
        ], $budget);
        $uri = '/api/v1/budgets/'.$budget['id'];

        $this->requestAs($client, $alice, 'GET', $uri);
        self::assertResponseIsSuccessful();
        self::assertSame($budget, self::json($client));

        $this->requestAs($client, $alice, 'PATCH', $uri, ['limit' => '350.00']);
        self::assertResponseIsSuccessful();
        self::assertSame(['350.00', '350.00'], [self::json($client)['limit'], self::json($client)['remaining']]);

        $this->requestAs($client, $alice, 'DELETE', $uri);
        self::assertResponseStatusCodeSame(204);
        $this->requestAs($client, $alice, 'GET', $uri);
        self::assertResponseStatusCodeSame(404);
    }

    public function testDuplicateForTheSameMonthIsAConflict(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->createBudget($client, $alice, $category);

        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $category, 'month' => '2026-12', 'limit' => '50.00']);

        self::assertProblem($client, 409, 'A budget already exists for this category and month.');
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');

        // outro mês e outra categoria continuam a poder ter orçamento
        $this->createBudget($client, $alice, $category, ['month' => '2027-01']);
        $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Lazer'));
    }

    public function testIncomeAndArchivedCategoriesAreRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $this->createCategory($client, $alice, 'Salário', 'INCOME'), 'month' => '2026-12', 'limit' => '100.00']);
        self::assertProblem($client, 422, 'Budgets only apply to expense categories.');

        $archived = $this->createCategory($client, $alice, 'Antiga');
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$archived/archive");
        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $archived, 'month' => '2026-12', 'limit' => '100.00']);
        self::assertProblem($client, 422, 'Category is archived.');
    }

    /** @param array<string, mixed> $payload */
    #[DataProvider('invalidPayloads')]
    public function testValidation(array $payload, string $field): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Casa');

        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $category, 'month' => '2026-12', 'limit' => '300.00', ...$payload]);

        self::assertResponseStatusCodeSame(422);
        if ('' !== $field) {
            self::assertIsArray(self::json($client)['errors']);
            self::assertArrayHasKey($field, self::json($client)['errors']);
        }
    }

    /** @return iterable<string, array{array<string, mixed>, string}> */
    public static function invalidPayloads(): iterable
    {
        yield 'limite zero' => [['limit' => '0'], ''];   // MoneyFactory: regra de negócio, sem "errors"
        yield 'limite negativo' => [['limit' => '-5'], 'limit'];
        yield 'limite com casas a mais para EUR' => [['limit' => '1.234'], ''];
        yield 'mês 13' => [['month' => '2026-13'], 'month'];
        yield 'mês com dia' => [['month' => '2026-12-01'], 'month'];
        yield 'categoria inválida' => [['categoryId' => 'abc'], 'categoryId'];
    }

    public function testPatchCannotChangeCategoryOrMonthAndRejectsInvalidLimit(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Casa'));

        foreach ([['limit' => '0'], ['limit' => '-1'], ['limit' => '10.00', 'month' => '2027-01']] as $payload) {
            $this->requestAs($client, $alice, 'PATCH', "/api/v1/budgets/$id", $payload);
            self::assertResponseStatusCodeSame(422);
        }
        $this->requestAs($client, $alice, 'GET', "/api/v1/budgets/$id");
        self::assertSame(['300.00', '2026-12'], [self::json($client)['limit'], self::json($client)['month']]);
    }

    public function testCategoryOfAnotherUserIsNotFound(): void
    {
        $client = static::createClient();
        $bobCategory = $this->createCategory($client, $this->createUser(), 'Casa');

        $this->requestAs($client, $this->createUser(), 'POST', '/api/v1/budgets', ['categoryId' => $bobCategory, 'month' => '2026-12', 'limit' => '10.00']);

        self::assertProblem($client, 404, 'Category not found.');
    }

    public function testOtherUserCannotSeeOrChangeTheBudget(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Casa'));

        $this->assertNotVisibleToOtherUser($client, 'GET', "/api/v1/budgets/$id");
        $this->assertNotVisibleToOtherUser($client, 'PATCH', "/api/v1/budgets/$id", ['limit' => '1.00']);
        $this->assertNotVisibleToOtherUser($client, 'DELETE', "/api/v1/budgets/$id");

        $this->requestAs($client, $this->createUser(), 'GET', '/api/v1/budgets?month=2026-12');
        self::assertSame([], self::json($client));

        $this->requestAs($client, $alice, 'GET', "/api/v1/budgets/$id");
        self::assertResponseIsSuccessful();
        self::assertSame('300.00', self::json($client)['limit']);
    }

    public function testListIsFilteredByMonthAndSortedByCategoryName(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Lazer'));
        $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Casa'));
        $this->createBudget($client, $alice, $this->createCategory($client, $alice, 'Saúde'), ['month' => '2027-01']);

        $this->requestAs($client, $alice, 'GET', '/api/v1/budgets?month=2026-12');

        self::assertResponseIsSuccessful();
        self::assertSame(['Casa', 'Lazer'], array_column(self::json($client), 'categoryName'));

        $this->requestAs($client, $alice, 'GET', '/api/v1/budgets?month=12-2026');
        self::assertResponseStatusCodeSame(422);
    }

    public function testListDefaultsToTheCurrentMonthInTheUserTimezone(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $this->requestAs($client, $alice, 'PATCH', '/api/v1/me', ['timezone' => 'Pacific/Auckland']);
        self::assertResponseIsSuccessful();
        $category = $this->createCategory($client, $alice, 'Casa');
        $this->createBudget($client, $alice, $category, ['month' => '2026-12', 'limit' => '1.00']);
        $this->createBudget($client, $alice, $category, ['month' => '2027-01', 'limit' => '2.00']);

        // em UTC ainda é dezembro; em Auckland já é janeiro
        self::mockTime('2026-12-31 23:30:00 UTC');
        $this->requestAs($client, $alice, 'GET', '/api/v1/budgets');

        self::assertResponseIsSuccessful();
        self::assertSame(['2027-01'], array_column(self::json($client), 'month'));
    }

    public function testResponsesIncludeTheSpending(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice);
        $casa = $this->createCategory($client, $alice, 'Casa');
        $renda = $this->createCategory($client, $alice, 'Renda', parentId: $casa);
        $this->createExpense($client, $alice, $account, $casa, ['amount' => '123.00', 'date' => '2026-12-05']);
        $this->createExpense($client, $alice, $account, $renda, ['amount' => '200.00', 'date' => '2026-12-10']);
        $casaBudget = $this->createBudget($client, $alice, $casa);

        $this->requestAs($client, $alice, 'GET', '/api/v1/budgets?month=2026-12');

        self::assertSame([['323.00', '-23.00', 107]], array_map(
            static fn (mixed $b): array => \is_array($b) ? [$b['spent'], $b['remaining'], $b['percent']] : [],
            self::json($client),
        ));

        // as respostas de um só orçamento têm o mesmo formato
        $this->requestAs($client, $alice, 'GET', "/api/v1/budgets/$casaBudget");
        self::assertSame('323.00', self::json($client)['spent']);
        $this->requestAs($client, $alice, 'PATCH', "/api/v1/budgets/$casaBudget", ['limit' => '646.00']);
        self::assertSame(['323.00', '323.00', 50], [self::json($client)['spent'], self::json($client)['remaining'], self::json($client)['percent']]);

        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', ['categoryId' => $renda, 'month' => '2026-12', 'limit' => '200.00']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['200.00', '0.00', 100], [self::json($client)['spent'], self::json($client)['remaining'], self::json($client)['percent']]);
    }

    public function testYearZeroIsNotAMonth(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'GET', '/api/v1/budgets?month=0000-05');
        self::assertResponseStatusCodeSame(422);
        $this->requestAs($client, $alice, 'POST', '/api/v1/budgets', [
            'categoryId' => $this->createCategory($client, $alice, 'Casa'), 'month' => '0000-05', 'limit' => '10.00',
        ]);
        self::assertResponseStatusCodeSame(422);
    }
}
