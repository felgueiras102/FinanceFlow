<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Support\IsolationTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class AccountControllerTest extends IsolationTestCase
{
    private const URI = '/api/v1/accounts';
    private const VALID = [
        'name' => 'Conta à ordem',
        'type' => 'CHECKING',
        'openingBalance' => '1000.00',
        'openingDate' => '2026-01-01',
    ];

    /** @return array<mixed> */
    private static function json(KernelBrowser $client): array
    {
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    /** @param array<string, mixed> $overrides */
    private function createAccount(KernelBrowser $client, User $owner, array $overrides = []): string
    {
        $this->requestAs($client, $owner, 'POST', self::URI, [...self::VALID, ...$overrides]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    public function testCreateAndShow(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$id);

        self::assertResponseIsSuccessful();
        self::assertSame([
            'id' => $id,
            'name' => 'Conta à ordem',
            'type' => 'CHECKING',
            'openingBalance' => '1000.00',
            'openingDate' => '2026-01-01',
            'currency' => 'EUR',
            'archived' => false,
            'balance' => '1000.00',
            'transactionCount' => 0,
            'archivedAt' => null,
            'creditLimit' => null,
            'creditUsed' => null,
            'creditAvailable' => null,
            'allocated' => '0.00',
            'available' => '1000.00',
            'warning' => false,
        ], self::json($client));
    }

    public function testOpeningBalanceCanBeNegativeAndDefaultsToZero(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->createAccount($client, $alice, ['type' => 'CREDIT_CARD', 'openingBalance' => '-250.5']);
        self::assertSame('-250.50', self::json($client)['openingBalance']);

        $this->requestAs($client, $alice, 'POST', self::URI, ['name' => 'Carteira', 'type' => 'CASH', 'openingDate' => '2026-01-01']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('0.00', self::json($client)['openingBalance']);
    }

    public function testUpdateChangesOnlyTheSentFields(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$id, ['name' => 'Conta principal']);
        self::assertResponseIsSuccessful();
        self::assertSame('Conta principal', self::json($client)['name']);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$id, ['type' => 'SAVINGS']);
        self::assertResponseIsSuccessful();

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$id);
        $account = self::json($client);
        self::assertSame('Conta principal', $account['name']);
        self::assertSame('SAVINGS', $account['type']);
        self::assertSame('1000.00', $account['openingBalance']);
    }

    public function testArchiveIsIdempotentAndHidesTheAccountFromTheList(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertCount(1, self::json($client));

        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$id.'/archive');
        self::assertResponseStatusCodeSame(204);
        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$id.'/archive');
        self::assertResponseStatusCodeSame(204);

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertSame([], self::json($client));

        $this->requestAs($client, $alice, 'GET', self::URI.'?includeArchived=true');
        $accounts = self::json($client);
        self::assertCount(1, $accounts);
        self::assertIsArray($accounts[0]);
        self::assertTrue($accounts[0]['archived']);
    }

    public function testAccountsCannotBeDeleted(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'DELETE', self::URI.'/'.$id);

        self::assertResponseStatusCodeSame(405);
    }

    /** @param array<string, mixed> $overrides */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadReturns422(array $overrides): void
    {
        $client = static::createClient();
        $this->requestAs($client, $this->createUser(), 'POST', self::URI, [...self::VALID, ...$overrides]);

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('content-type', 'application/problem+json');
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'currency different from the base currency' => [['currency' => 'USD']];
        yield 'too many decimals for the currency' => [['openingBalance' => '12.345']];
        yield 'balance with a trailing newline' => [['openingBalance' => "12.34\n"]];
        yield 'balance with a comma' => [['openingBalance' => '12,34']];
        yield 'unknown type' => [['type' => 'CRYPTO']];
        yield 'blank name' => [['name' => '   ']];
        yield 'invalid date' => [['openingDate' => '2026-02-30']];
        yield 'empty date' => [['openingDate' => '']];
    }

    public function testUpdateRejectsBlankName(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$id, ['name' => '   ']);

        self::assertResponseStatusCodeSame(422);
    }

    public function testOtherUserCannotSeeOrChangeTheAccount(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);
        $uri = self::URI.'/'.$id;

        $this->assertNotVisibleToOtherUser($client, 'GET', $uri);
        $this->assertNotVisibleToOtherUser($client, 'PATCH', $uri, ['name' => 'Roubada']);
        $this->assertNotVisibleToOtherUser($client, 'POST', $uri.'/archive');

        $this->requestAs($client, $this->createUser(), 'GET', self::URI.'?includeArchived=true');
        self::assertSame([], self::json($client));

        $this->requestAs($client, $alice, 'GET', $uri);
        self::assertResponseIsSuccessful();
        $account = self::json($client);
        self::assertSame('Conta à ordem', $account['name']);
        self::assertFalse($account['archived']);
    }

    public function testAnonymousGets401(): void
    {
        $client = static::createClient();
        $client->request('GET', self::URI);

        self::assertResponseStatusCodeSame(401);
    }
}
