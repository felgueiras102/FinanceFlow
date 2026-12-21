<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use App\Identity\Domain\User;
use App\Import\Application\ImportBatchExpirer;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** DELETE /imports/{id}: the owner gives up an import that was not confirmed. */
final class DiscardImportTest extends ImportTestCase
{
    /** @return array{0: KernelBrowser, 1: User, 2: string} */
    private function userWithAccount(): array
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();

        return [$client, $user, $this->createAccount($client, $user)];
    }

    private function conn(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    private function discard(KernelBrowser $client, User $user, string $batchId): void
    {
        $this->requestAs($client, $user, 'DELETE', "/api/v1/imports/$batchId");
    }

    /** @return list<string> the ids in GET /imports */
    private function listed(KernelBrowser $client, User $user): array
    {
        $this->requestAs($client, $user, 'GET', '/api/v1/imports?limit=100');
        self::assertResponseIsSuccessful();

        /** @var list<string> $ids */
        $ids = array_column((array) self::json($client)['items'], 'id');

        return $ids;
    }

    public function testOwnerDiscardsAnImportInReview(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId);
        $kept = $this->uploadOk($client, $user, $accountId);

        $this->discard($client, $user, $id);

        self::assertResponseStatusCodeSame(204);
        self::assertSame('', (string) $client->getResponse()->getContent());
        self::assertSame([$kept], $this->listed($client, $user));
        $this->requestAs($client, $user, 'GET', "/api/v1/imports/$id");
        self::assertResponseStatusCodeSame(404);
        // the rows and the file go with the batch, as on expiry
        self::assertSame(0, $this->conn()->fetchOne('SELECT COUNT(*) FROM import_row WHERE batch_id = ?', [$id]));
        $dir = self::getContainer()->getParameter('app.imports_dir');
        self::assertFileDoesNotExist("$dir/$id.csv");
        self::assertFileExists("$dir/$kept.csv");
        // nothing reached the account
        self::assertSame(0, $this->conn()->fetchOne('SELECT COUNT(*) FROM transaction WHERE account_id = ?', [$accountId]));

        $changes = $this->conn()->fetchOne("SELECT changes FROM audit_event WHERE action = 'import.discarded' AND resource_id = ?", [$id]);
        self::assertIsString($changes);
        self::assertSame(['accountId' => $accountId, 'filename' => 'extrato.csv', 'status' => 'VALIDATED'], json_decode($changes, true));
    }

    public function testImportNotMappedYetCanBeDiscarded(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadOk($client, $user, $accountId);

        $this->discard($client, $user, $id);

        self::assertResponseStatusCodeSame(204);
        self::assertSame([], $this->listed($client, $user));
    }

    public function testExpiredImportCanBeDiscarded(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId);
        $this->conn()->executeStatement("UPDATE import_batch SET created_at = created_at - interval '25 hours' WHERE id = ?", [$id]);
        self::getContainer()->get(ImportBatchExpirer::class)->run();

        $this->discard($client, $user, $id);

        self::assertResponseStatusCodeSame(204);
        self::assertSame([], $this->listed($client, $user));
    }

    public function testConfirmedImportCannotBeDiscarded(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId);
        $this->confirm($client, $user, $id);
        self::assertResponseIsSuccessful();

        $this->discard($client, $user, $id);

        self::assertProblem($client, 409, 'This import is already confirmed.');
        self::assertSame('IMPORT_ALREADY_CONFIRMED', self::json($client)['code']);
        self::assertSame([$id], $this->listed($client, $user));
        self::assertSame('CONFIRMED', $this->show($client, $user, $id)['status']);
        self::assertSame(2, $this->conn()->fetchOne('SELECT COUNT(*) FROM transaction WHERE account_id = ?', [$accountId]));
    }

    public function testAnotherUsersImportIsNotFound(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId);

        $this->assertNotVisibleToOtherUser($client, 'DELETE', "/api/v1/imports/$id");

        self::assertSame([$id], $this->listed($client, $user));
        self::assertSame('VALIDATED', $this->show($client, $user, $id)['status']);
    }

    public function testDiscardedImportCannotBeConfirmedOrDiscardedAgain(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadAndMap($client, $user, $accountId);
        $this->discard($client, $user, $id);
        self::assertResponseStatusCodeSame(204);

        $this->discard($client, $user, $id);
        self::assertResponseStatusCodeSame(404);
        $this->confirm($client, $user, $id);
        self::assertResponseStatusCodeSame(404);
    }

    public function testWithoutCsrfTokenIsForbidden(): void
    {
        [$client, $user, $accountId] = $this->userWithAccount();
        $id = $this->uploadOk($client, $user, $accountId);

        $client->loginUser($user, 'api');
        $client->jsonRequest('DELETE', "/api/v1/imports/$id");

        self::assertResponseStatusCodeSame(403);
        self::assertSame('CSRF_INVALID', self::json($client)['code']);
        self::assertSame([$id], $this->listed($client, $user));
    }
}
