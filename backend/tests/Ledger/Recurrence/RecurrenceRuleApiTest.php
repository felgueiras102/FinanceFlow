<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Recurrence;

use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;

final class RecurrenceRuleApiTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    private const string URI = '/api/v1/recurrence-rules';

    private KernelBrowser $client;
    private User $alice;
    private string $account;
    private string $expenseCategory;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->alice = $this->createUser();
        $this->account = $this->createAccount($this->client, $this->alice);
        $this->expenseCategory = $this->createCategory($this->client, $this->alice, 'Casa');
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        return [
            'accountId' => $this->account, 'categoryId' => $this->expenseCategory, 'type' => 'EXPENSE', 'amount' => '650.00',
            'description' => 'Renda', 'frequency' => 'MONTHLY', 'intervalCount' => 1, 'dayOfMonth' => 31, 'startDate' => '2027-01-31',
        ];
    }

    /** @param array<string, mixed> $overrides */
    private function createRule(array $overrides = []): string
    {
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), ...$overrides]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($this->client)['id'];
        self::assertIsString($id);

        return $id;
    }

    /** @return array<mixed> */
    private function rule(string $id): array
    {
        $this->requestAs($this->client, $this->alice, 'GET', self::URI.'/'.$id);
        self::assertResponseIsSuccessful();

        return self::json($this->client);
    }

    public function testCreateMonthlyOnTheLastDay(): void
    {
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, $this->payload());

        self::assertResponseStatusCodeSame(201);
        $rule = self::json($this->client);
        self::assertIsString($rule['id']);
        self::assertSame([
            'id' => $rule['id'],
            'accountId' => $this->account,
            'accountName' => 'Conta',
            'categoryId' => $this->expenseCategory,
            'categoryName' => 'Casa',
            'type' => 'EXPENSE',
            'amount' => '650.00',
            'currency' => 'EUR',
            'description' => 'Renda',
            'frequency' => 'MONTHLY',
            'intervalCount' => 1,
            'dayOfMonth' => 31,
            'startDate' => '2027-01-31',
            'endDate' => null,
            'nextOccurrenceDate' => '2027-01-31',
            'status' => 'ACTIVE',
        ], $rule);
        self::assertSame($rule, $this->rule($rule['id']));
    }

    public function testFirstOccurrenceAndDefaults(): void
    {
        // o dia 5 de janeiro é anterior ao início: a primeira ocorrência é 5 de fevereiro
        $id = $this->createRule(['dayOfMonth' => 5, 'startDate' => '2027-01-20']);
        self::assertSame('2027-02-05', $this->rule($id)['nextOccurrenceDate']);

        // sem dayOfMonth, uma regra mensal usa o dia do início
        $id = $this->createRule(['dayOfMonth' => null, 'startDate' => '2027-01-20']);
        self::assertSame([20, '2027-01-20'], [$this->rule($id)['dayOfMonth'], $this->rule($id)['nextOccurrenceDate']]);

        // regras semanais não têm dayOfMonth
        $id = $this->createRule(['frequency' => 'WEEKLY', 'dayOfMonth' => null, 'intervalCount' => 2, 'startDate' => '2027-01-04']);
        self::assertSame([null, '2027-01-04', 2], [$this->rule($id)['dayOfMonth'], $this->rule($id)['nextOccurrenceDate'], $this->rule($id)['intervalCount']]);

        // sem nenhuma ocorrência antes do fim, a regra nasce terminada
        $id = $this->createRule(['dayOfMonth' => 5, 'startDate' => '2027-01-20', 'endDate' => '2027-01-31']);
        self::assertSame([null, 'ENDED'], [$this->rule($id)['nextOccurrenceDate'], $this->rule($id)['status']]);
    }

    /** @param array<string, mixed> $overrides */
    #[DataProvider('invalidPayloads')]
    public function testValidation(array $overrides, string $field): void
    {
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), ...$overrides]);

        self::assertResponseStatusCodeSame(422);
        self::assertIsArray(self::json($this->client)['errors']);
        self::assertArrayHasKey($field, self::json($this->client)['errors']);
    }

    /** @return iterable<string, array{array<string, mixed>, string}> */
    public static function invalidPayloads(): iterable
    {
        yield 'endDate antes de startDate' => [['startDate' => '2027-03-01', 'endDate' => '2027-02-01'], 'endDate'];
        yield 'dayOfMonth numa regra semanal' => [['frequency' => 'WEEKLY'], 'dayOfMonth'];
        yield 'dayOfMonth 32' => [['dayOfMonth' => 32], 'dayOfMonth'];
        yield 'dayOfMonth 0' => [['dayOfMonth' => 0], 'dayOfMonth'];
        yield 'intervalCount 0' => [['intervalCount' => 0], 'intervalCount'];
        yield 'transferência' => [['type' => 'TRANSFER_IN'], 'type'];
        yield 'frequência desconhecida' => [['frequency' => 'HOURLY', 'dayOfMonth' => null], 'frequency'];
        yield 'montante negativo' => [['amount' => '-1'], 'amount'];
        yield 'data inválida' => [['startDate' => '2027-02-30'], 'startDate'];
    }

    public function testBusinessRulesAreRejected(): void
    {
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'categoryId' => $this->createCategory($this->client, $this->alice, 'Salário', 'INCOME')]);
        self::assertProblem($this->client, 422, 'Category kind does not match transaction type.');

        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'amount' => '0']);
        self::assertResponseStatusCodeSame(422);

        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'amount' => '1.234']);
        self::assertResponseStatusCodeSame(422);

        $this->requestAs($this->client, $this->alice, 'POST', "/api/v1/accounts/{$this->account}/archive");
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, $this->payload());
        self::assertProblem($this->client, 422, 'Account is archived.');
    }

    public function testPauseAndResumeTransitions(): void
    {
        $id = $this->createRule();

        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");
        self::assertProblem($this->client, 409, 'Only paused rules can be resumed.');

        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");
        self::assertResponseIsSuccessful();
        self::assertSame('PAUSED', self::json($this->client)['status']);

        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");
        self::assertProblem($this->client, 409, 'Only active rules can be paused.');
        self::assertSame('PAUSED', $this->rule($id)['status']);
    }

    public function testResumeDoesNotGoBackInTime(): void
    {
        $id = $this->createRule();
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");

        self::mockTime('2027-05-10 12:00:00 UTC');
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");

        self::assertResponseIsSuccessful();
        self::assertSame(['ACTIVE', '2027-05-31'], [self::json($this->client)['status'], self::json($this->client)['nextOccurrenceDate']]);
    }

    public function testResumeUsesTodayInTheUserTimezone(): void
    {
        $id = $this->createRule(['frequency' => 'DAILY', 'dayOfMonth' => null, 'startDate' => '2027-05-01']);
        $this->requestAs($this->client, $this->alice, 'PATCH', '/api/v1/me', ['timezone' => 'Pacific/Auckland']);
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");

        // ainda 9 de maio em UTC, já 10 em Auckland
        self::mockTime('2027-05-09 13:00:00 UTC');
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");

        self::assertSame('2027-05-10', self::json($this->client)['nextOccurrenceDate']);
    }

    public function testResumeAfterTheEndEndsTheRule(): void
    {
        $id = $this->createRule(['endDate' => '2027-03-31']);
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");

        self::mockTime('2027-05-10 12:00:00 UTC');
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");

        self::assertSame(['ENDED', null], [self::json($this->client)['status'], self::json($this->client)['nextOccurrenceDate']]);
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");
        self::assertResponseStatusCodeSame(409);
    }

    public function testPatch(): void
    {
        $id = $this->createRule();
        $other = $this->createCategory($this->client, $this->alice, 'Habitação');

        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['amount' => '700.00', 'description' => '  Renda nova ', 'categoryId' => $other, 'endDate' => '2027-12-31']);

        self::assertResponseIsSuccessful();
        $rule = self::json($this->client);
        self::assertSame(['700.00', 'Renda nova', $other, 'Habitação', '2027-12-31', 'ACTIVE'],
            [$rule['amount'], $rule['description'], $rule['categoryId'], $rule['categoryName'], $rule['endDate'], $rule['status']]);

        // "endDate": null tira o fim; um campo ausente não muda
        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['endDate' => null]);
        self::assertSame([null, '700.00'], [self::json($this->client)['endDate'], self::json($this->client)['amount']]);
    }

    public function testPatchEndDateBeforeTheNextOccurrenceEndsTheRule(): void
    {
        $id = $this->createRule(['startDate' => '2027-01-31']);

        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['endDate' => '2027-01-31']);
        self::assertSame(['ACTIVE', '2027-01-31'], [self::json($this->client)['status'], self::json($this->client)['nextOccurrenceDate']]);

        $id = $this->createRule(['startDate' => '2027-01-20', 'dayOfMonth' => 25]);
        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['endDate' => '2027-01-24']);
        self::assertSame(['ENDED', null], [self::json($this->client)['status'], self::json($this->client)['nextOccurrenceDate']]);

        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['amount' => '1.00']);
        self::assertProblem($this->client, 422, 'Ended rules cannot be changed. Create a new rule.');
    }

    public function testPatchIsValidated(): void
    {
        $id = $this->createRule();

        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['endDate' => '2026-12-31']);
        self::assertProblem($this->client, 422, 'endDate must be on or after startDate.');

        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['categoryId' => $this->createCategory($this->client, $this->alice, 'Salário', 'INCOME')]);
        self::assertProblem($this->client, 422, 'Category kind does not match transaction type.');

        foreach (['frequency' => 'WEEKLY', 'startDate' => '2027-02-01', 'accountId' => $this->account, 'amount' => '0'] as $field => $value) {
            $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", [$field => $value]);
            self::assertResponseStatusCodeSame(422, $field);
        }

        self::assertSame(['650.00', null, 'MONTHLY', 'Casa'], [$this->rule($id)['amount'], $this->rule($id)['endDate'], $this->rule($id)['frequency'], $this->rule($id)['categoryName']]);
    }

    public function testListIsSortedAndFiltered(): void
    {
        $later = $this->createRule(['startDate' => '2027-03-31']);
        $sooner = $this->createRule(['startDate' => '2027-02-28', 'dayOfMonth' => 28]);
        $paused = $this->createRule(['startDate' => '2027-01-31']);
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$paused/pause");
        $ended = $this->createRule(['startDate' => '2027-01-20', 'dayOfMonth' => 5, 'endDate' => '2027-01-31']);

        $this->requestAs($this->client, $this->alice, 'GET', self::URI);
        self::assertSame([$paused, $sooner, $later, $ended], array_column(self::json($this->client), 'id'));

        $this->requestAs($this->client, $this->alice, 'GET', self::URI.'?status=ACTIVE');
        self::assertSame([$sooner, $later], array_column(self::json($this->client), 'id'));

        $this->requestAs($this->client, $this->alice, 'GET', self::URI.'?status=paused');
        self::assertResponseStatusCodeSame(422);

        $this->requestAs($this->client, $this->createUser(), 'GET', self::URI);
        self::assertSame([], self::json($this->client));
    }

    public function testAccountAndCategoryOfAnotherUserAreNotFound(): void
    {
        $bob = $this->createUser();

        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'accountId' => $this->createAccount($this->client, $bob)]);
        self::assertProblem($this->client, 404, 'Account not found.');

        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'categoryId' => $this->createCategory($this->client, $bob, 'Casa')]);
        self::assertProblem($this->client, 404, 'Category not found.');

        $id = $this->createRule();
        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['categoryId' => $this->createCategory($this->client, $bob, 'Lazer')]);
        self::assertProblem($this->client, 404, 'Category not found.');
    }

    public function testOtherUserCannotSeeOrChangeTheRule(): void
    {
        $id = $this->createRule();

        $this->assertNotVisibleToOtherUser($this->client, 'GET', self::URI."/$id");
        $this->assertNotVisibleToOtherUser($this->client, 'PATCH', self::URI."/$id", ['amount' => '1.00']);
        $this->assertNotVisibleToOtherUser($this->client, 'POST', self::URI."/$id/pause");
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/pause");
        $this->assertNotVisibleToOtherUser($this->client, 'POST', self::URI."/$id/resume");

        self::assertSame(['650.00', 'PAUSED'], [$this->rule($id)['amount'], $this->rule($id)['status']]);
    }

    public function testEmptyEndDateReturns422(): void
    {
        $this->requestAs($this->client, $this->alice, 'POST', self::URI, [...$this->payload(), 'endDate' => '']);
        self::assertResponseStatusCodeSame(422);

        $id = $this->createRule();
        $this->requestAs($this->client, $this->alice, 'PATCH', self::URI."/$id", ['endDate' => '']);
        self::assertResponseStatusCodeSame(422);
        self::assertNull($this->rule($id)['endDate']);
    }

    #[DataProvider('archivable')]
    public function testArchivingPausesTheRulesAndTheyOnlyResumeAfterReactivating(string $resource, string $message): void
    {
        $id = $this->createRule();
        $rule = $this->rule($id);
        $resourceId = $rule['accounts' === $resource ? 'accountId' : 'categoryId'];
        self::assertIsString($resourceId);

        $this->requestAs($this->client, $this->alice, 'POST', "/api/v1/$resource/$resourceId/archive");
        self::assertResponseIsSuccessful();
        self::assertSame('PAUSED', $this->rule($id)['status']);

        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");
        self::assertProblem($this->client, 422, $message);
        self::assertSame('PAUSED', $this->rule($id)['status']);

        $this->requestAs($this->client, $this->alice, 'POST', "/api/v1/$resource/$resourceId/unarchive");
        self::assertResponseIsSuccessful();
        self::assertSame('PAUSED', $this->rule($id)['status'], 'reativar não retoma as regras sozinho');
        $this->requestAs($this->client, $this->alice, 'POST', self::URI."/$id/resume");
        self::assertResponseIsSuccessful();
        self::assertSame('ACTIVE', $this->rule($id)['status']);
    }

    /** @return iterable<string, array{string, string}> */
    public static function archivable(): iterable
    {
        yield 'conta' => ['accounts', 'Account is archived.'];
        yield 'categoria' => ['categories', 'Category is archived.'];
    }
}
