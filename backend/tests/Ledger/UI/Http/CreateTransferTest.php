<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Transfer\CreateTransfer;
use App\Ledger\Application\Transfer\CreateTransferInput;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\TransactionType;
use App\Tests\Ledger\UI\Http\Fixtures\FailingLegListener;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\DriverException;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Events;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class CreateTransferTest extends LedgerTestCase
{
    private const URI = '/api/v1/transfers';

    /** @return array{transfers: int, legs: int} as linhas de transferências do utilizador */
    private static function rowsOf(User $user): array
    {
        $conn = self::getContainer()->get(Connection::class);
        $id = $user->getId()->toRfc4122();

        $transfers = $conn->fetchOne('SELECT COUNT(*) FROM transfer WHERE user_id = ?', [$id]);
        $legs = $conn->fetchOne("SELECT COUNT(*) FROM transaction WHERE user_id = ? AND type IN ('TRANSFER_IN', 'TRANSFER_OUT')", [$id]);
        self::assertIsInt($transfers);
        self::assertIsInt($legs);

        return ['transfers' => $transfers, 'legs' => $legs];
    }

    /** @param array<string, string> $overrides */
    private function post(KernelBrowser $client, User $user, string $from, string $to, array $overrides = []): void
    {
        $this->requestAs($client, $user, 'POST', self::URI, [
            'fromAccountId' => $from, 'toAccountId' => $to, 'amount' => '250.00', 'date' => '2026-03-10', 'description' => ' Poupança mensal ',
            ...$overrides,
        ]);
    }

    public function testCreatesTheTransferAndBothLegs(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createAccount($client, $alice);
        $to = $this->createAccount($client, $alice);

        $this->post($client, $alice, $from, $to);

        self::assertResponseStatusCodeSame(201);
        $created = self::json($client);
        self::assertIsString($created['id']);
        self::assertIsArray($created['legs']);
        self::assertCount(2, $created['legs']);
        [$out, $in] = $created['legs'];
        self::assertIsArray($out);
        self::assertIsArray($in);
        self::assertSame([
            'id' => $created['id'],
            'fromAccountId' => $from,
            'toAccountId' => $to,
            'amount' => '250.00',
            'currency' => 'EUR',
            'date' => '2026-03-10',
            'description' => 'Poupança mensal',
            'status' => 'CONFIRMED',
            'reversalOfId' => null,
            'legs' => [
                ['id' => $out['id'], 'accountId' => $from, 'type' => 'TRANSFER_OUT', 'status' => 'CONFIRMED'],
                ['id' => $in['id'], 'accountId' => $to, 'type' => 'TRANSFER_IN', 'status' => 'CONFIRMED'],
            ],
        ], $created);

        // as pernas são transações normais, sem categoria e com os dados da transferência
        foreach ([$out, $in] as $leg) {
            self::assertIsString($leg['id']);
            $this->requestAs($client, $alice, 'GET', '/api/v1/transactions/'.$leg['id']);
            $transaction = self::json($client);
            self::assertSame(
                [null, '250.00', '2026-03-10', 'Poupança mensal', $created['id']],
                [$transaction['categoryId'], $transaction['amount'], $transaction['date'], $transaction['description'], $transaction['transferId']],
            );
        }

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$created['id']);
        self::assertResponseIsSuccessful();
        self::assertSame($created, self::json($client));
    }

    public function testListIsPaginatedAndNewestFirst(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);
        $b = $this->createAccount($client, $alice);
        $older = $this->createTransfer($client, $alice, $a, $b, ['date' => '2026-03-01']);
        $newer = $this->createTransfer($client, $alice, $b, $a, ['date' => '2026-03-05']);

        $this->requestAs($client, $alice, 'GET', self::URI.'?limit=1');
        $page = self::json($client);
        self::assertSame([1, 1, 2], [$page['page'], $page['limit'], $page['total']]);
        self::assertIsArray($page['items']);
        self::assertIsArray($page['items'][0]);
        self::assertSame($newer, $page['items'][0]['id']);
        self::assertIsArray($page['items'][0]['legs']);
        self::assertCount(2, $page['items'][0]['legs']);

        $this->requestAs($client, $alice, 'GET', self::URI.'?limit=1&page=2');
        $page = self::json($client);
        self::assertIsArray($page['items']);
        self::assertIsArray($page['items'][0]);
        self::assertSame($older, $page['items'][0]['id']);

        // outro utilizador não vê nada
        $this->requestAs($client, $this->createUser(), 'GET', self::URI);
        self::assertSame(['items' => [], 'page' => 1, 'limit' => 25, 'total' => 0], self::json($client));

        $this->requestAs($client, $alice, 'GET', self::URI.'?limit=500');
        self::assertResponseStatusCodeSame(422);
    }

    public function testSameAccountIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $a = $this->createAccount($client, $alice);

        $this->post($client, $alice, $a, $a);

        self::assertProblem($client, 422, 'The request contains invalid fields.');
        self::assertSame(['toAccountId' => ['Choose a different destination account.']], self::json($client)['errors']);
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    public function testArchivedAccountsAreRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $active = $this->createAccount($client, $alice);
        $archived = $this->createAccount($client, $alice);
        $this->requestAs($client, $alice, 'POST', "/api/v1/accounts/$archived/archive");

        foreach ([[$active, $archived], [$archived, $active]] as [$from, $to]) {
            $this->post($client, $alice, $from, $to);
            self::assertProblem($client, 422, 'Account is archived.');
        }
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    public function testDifferentCurrencyIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $eur = $this->createAccount($client, $alice);
        // a API só cria contas na moeda base, por isso esta vai diretamente para a BD
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $owner = $em->find(User::class, $alice->getId());
        self::assertNotNull($owner);
        $usd = new Account($owner, 'Dólares', AccountType::CHECKING, Money::zero('USD'), new \DateTimeImmutable('2026-01-01'));
        $em->persist($usd);
        $em->flush();

        $this->post($client, $alice, $eur, (string) $usd->getId());

        self::assertProblem($client, 422, 'Both accounts must use the same currency.');
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    /** @param array<string, string> $payload */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadReturns422(array $payload): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->post($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice), $payload);

        self::assertResponseStatusCodeSame(422);
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    /** @return iterable<string, array{array<string, string>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'zero amount' => [['amount' => '0']];
        yield 'negative amount' => [['amount' => '-5.00']];
        yield 'too many decimals' => [['amount' => '12.345']];
        yield 'invalid date' => [['date' => '2026-02-30']];
        yield 'malformed account' => [['fromAccountId' => 'abc']];
        yield 'description too long' => [['description' => str_repeat('a', 256)]];
    }

    public function testAccountOfAnotherUserIsNotFound(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $mine = $this->createAccount($client, $alice);
        $bobs = $this->createAccount($client, $bob);

        // a conta de destino (ou de origem) de outro utilizador responde como se não existisse
        foreach ([[$mine, $bobs], [$bobs, $mine]] as [$from, $to]) {
            $this->post($client, $alice, $from, $to);
            self::assertProblem($client, 404, 'Account not found.');
        }
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($bob));
    }

    public function testOtherUserCannotSeeTheTransfer(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createTransfer($client, $alice, $this->createAccount($client, $alice), $this->createAccount($client, $alice));

        $this->assertNotVisibleToOtherUser($client, 'GET', self::URI.'/'.$id);
    }

    public function testTransactionsEndpointCannotCreateLegs(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();

        $this->requestAs($client, $alice, 'POST', '/api/v1/transactions', [
            'type' => 'TRANSFER_OUT', 'accountId' => $this->createAccount($client, $alice), 'categoryId' => $this->createCategory($client, $alice, 'Casa'),
            'amount' => '10.00', 'date' => '2026-03-10',
        ]);

        self::assertResponseStatusCodeSame(422);
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    public function testNothingIsSavedWhenTheSecondLegFails(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createAccount($client, $alice);
        $to = $this->createAccount($client, $alice);

        $container = self::getContainer();
        $em = $container->get(EntityManagerInterface::class);
        $user = $em->find(User::class, $alice->getId());
        self::assertNotNull($user);
        // a perna TRANSFER_OUT já foi inserida quando a TRANSFER_IN falha
        $em->getEventManager()->addEventListener([Events::postPersist], new FailingLegListener(TransactionType::TRANSFER_IN));

        try {
            $container->get(CreateTransfer::class)($user, new CreateTransferInput($from, $to, '10.00', '2026-03-10'));
            self::fail('Expected the simulated failure.');
        } catch (\RuntimeException $e) {
            self::assertSame('Simulated failure while writing a transfer leg.', $e->getMessage());
        }

        // o EntityManager fica fechado depois da exceção: conta-se pela ligação DBAL
        self::assertSame(['transfers' => 0, 'legs' => 0], self::rowsOf($alice));
    }

    public function testDatabaseRejectsLegsWithoutTransfer(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createExpense($client, $alice, $this->createAccount($client, $alice), $this->createCategory($client, $alice, 'Casa'));

        // CHECK chk_transaction_transfer_leg (o DBAL não tem uma exceção própria para CHECKs)
        $this->expectException(DriverException::class);
        self::getContainer()->get(Connection::class)->executeStatement("UPDATE transaction SET type = 'TRANSFER_IN', category_id = NULL WHERE id = ?", [$id]);
    }
}
