<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** GET /transfers: filtros por conta e período, e sem as linhas de estorno. */
final class ListTransfersTest extends LedgerTestCase
{
    private const URI = '/api/v1/transfers';

    /** @return list<string> as descrições, pela ordem da lista */
    private function list(KernelBrowser $client, User $owner, string $query = ''): array
    {
        $this->requestAs($client, $owner, 'GET', self::URI.$query);
        self::assertResponseIsSuccessful();
        $items = self::json($client)['items'];
        self::assertIsArray($items);

        $descriptions = [];
        foreach ($items as $item) {
            self::assertIsArray($item);
            self::assertIsString($item['description']);
            $descriptions[] = $item['description'];
        }

        return $descriptions;
    }

    public function testReversalsAreLeftOutAndTheOriginalShowsAsReversed(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        [$a, $b] = [$this->createAccount($client, $alice), $this->createAccount($client, $alice, ['name' => 'B'])];
        $this->createTransfer($client, $alice, $a, $b, ['description' => 'Mantida', 'date' => '2026-03-01']);
        $reversed = $this->createTransfer($client, $alice, $a, $b, ['description' => 'Errada', 'date' => '2026-03-02']);
        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$reversed.'/reversal');
        self::assertResponseStatusCodeSame(201);

        self::assertSame(['Errada', 'Mantida'], $this->list($client, $alice));
        self::assertSame(2, self::json($client)['total']);
        $items = self::json($client)['items'];
        self::assertIsArray($items);
        self::assertSame(['REVERSED', 'CONFIRMED'], array_column($items, 'status'));
    }

    public function testFiltersByAccountOnEitherSide(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice, ['name' => 'A']);
        $b = $this->createAccount($client, $alice, ['name' => 'B']);
        $c = $this->createAccount($client, $alice, ['name' => 'C']);
        $this->createTransfer($client, $alice, $a, $b, ['description' => 'A→B', 'date' => '2026-03-01']);
        $this->createTransfer($client, $alice, $b, $c, ['description' => 'B→C', 'date' => '2026-03-02']);
        $this->createTransfer($client, $alice, $c, $a, ['description' => 'C→A', 'date' => '2026-03-03']);

        self::assertSame(['B→C', 'A→B'], $this->list($client, $alice, '?accountId='.$b));
        self::assertSame(['C→A', 'A→B'], $this->list($client, $alice, '?accountId='.$a));
        self::assertSame(['C→A', 'B→C', 'A→B'], $this->list($client, $alice, '?accountId='));
    }

    public function testFiltersByPeriodWithInclusiveDates(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        [$a, $b] = [$this->createAccount($client, $alice), $this->createAccount($client, $alice, ['name' => 'B'])];
        foreach (['2026-01-31', '2026-02-01', '2026-02-28', '2026-03-01'] as $date) {
            $this->createTransfer($client, $alice, $a, $b, ['description' => $date, 'date' => $date]);
        }

        self::assertSame(['2026-02-28', '2026-02-01'], $this->list($client, $alice, '?from=2026-02-01&to=2026-02-28'));
        self::assertSame(['2026-03-01', '2026-02-28'], $this->list($client, $alice, '?from=2026-02-28'));
        self::assertSame(['2026-01-31'], $this->list($client, $alice, '?to=2026-01-31'));
        self::assertCount(4, $this->list($client, $alice));
    }

    public function testAnotherUsersAccountGivesNothing(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        [$a, $b] = [$this->createAccount($client, $alice), $this->createAccount($client, $alice, ['name' => 'B'])];
        $this->createTransfer($client, $alice, $a, $b);

        self::assertSame([], $this->list($client, $bob, '?accountId='.$a));
    }

    #[DataProvider('invalidQueries')]
    public function testInvalidFiltersAreRejected(string $query): void
    {
        $client = static::createClient();
        $this->requestAs($client, $this->createUser(), 'GET', self::URI.$query);

        self::assertResponseStatusCodeSame(422);
    }

    /** @return iterable<string, array{string}> */
    public static function invalidQueries(): iterable
    {
        yield 'account that is not a uuid' => ['?accountId=abc'];
        yield 'invalid from' => ['?from=2026-02-30'];
        yield 'to in another format' => ['?to=01-03-2026'];
    }
}
