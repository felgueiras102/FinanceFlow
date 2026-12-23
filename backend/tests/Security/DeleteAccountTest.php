<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Identity\Application\Event\UserDeleting;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Import\Infrastructure\ImportFiles;
use Doctrine\DBAL\Connection;
use Symfony\Component\EventDispatcher\EventDispatcherInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Uid\Uuid;

final class DeleteAccountTest extends SecurityTestCase
{
    private const PASSWORD = 'Teste-Segura-123!';
    private const URI = '/api/v1/me';

    /** Um utilizador com dados em todas as tabelas. */
    private function userWithEverything(): User
    {
        $user = $this->verifiedUser();
        $user->setPasswordHash(self::getContainer()->get(UserPasswordHasherInterface::class)->hashPassword($user, self::PASSWORD));
        self::getContainer()->get(UserRepository::class)->save($user);
        $this->session($user);

        $account = $this->account($user)['id'];
        $home = $this->category($user)['id'];
        $this->created($user, '/api/v1/categories', ['name' => 'Renda', 'kind' => 'EXPENSE', 'parentId' => $home]);
        $transaction = $this->createExpense($this->client, $user, $account, $home);
        $this->created($user, '/api/v1/transactions/'.$transaction.'/reversal', []);
        $transfer = $this->transfer($user)['id'];
        $this->created($user, '/api/v1/transfers/'.$transfer.'/reversal', []);
        $this->created($user, '/api/v1/budgets', ['categoryId' => $home, 'month' => '2026-12', 'limit' => '100.00']);
        $this->created($user, '/api/v1/recurrence-rules', [
            'type' => 'EXPENSE', 'accountId' => $account, 'categoryId' => $home, 'amount' => '650.00',
            'description' => 'Renda', 'frequency' => 'MONTHLY', 'startDate' => '2030-01-01', 'dayOfMonth' => 1,
        ]);
        $goal = $this->savingsGoal($user)['id'];
        $this->created($user, '/api/v1/savings-goals/'.$goal.'/contributions', ['accountId' => $account, 'amount' => '5.00', 'date' => date('Y-m-d')]);
        $this->importBatch($user);
        self::db()->executeStatement(
            "INSERT INTO reset_password_request (id, user_id, selector, hashed_token, requested_at, expires_at) VALUES (:id, :user, :selector, 'x', NOW(), NOW())",
            ['id' => Uuid::v7()->toRfc4122(), 'user' => $user->getId()->toRfc4122(), 'selector' => bin2hex(random_bytes(10))],
        );

        return $user;
    }

    private static function db(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    /** @return array<string, int> linhas do utilizador em cada tabela que tem user_id, e nas que dependem delas */
    private static function rowsOf(User $user): array
    {
        $id = ['id' => $user->getId()->toRfc4122()];
        $rows = [];
        // lidas do esquema: uma tabela nova com user_id também tem de ser apagada
        foreach (self::db()->fetchFirstColumn("SELECT table_name FROM information_schema.columns WHERE column_name = 'user_id' AND table_schema = 'public' ORDER BY 1") as $table) {
            self::assertIsString($table);
            $rows[$table] = self::countRows(\sprintf('SELECT COUNT(*) FROM "%s" WHERE user_id = :id', $table), $id);
        }
        $rows['app_user'] = self::countRows('SELECT COUNT(*) FROM app_user WHERE id = :id', $id);

        return $rows;
    }

    /** @param array<string, string> $params */
    private static function countRows(string $sql, array $params = []): int
    {
        $count = self::db()->fetchOne($sql, $params);
        self::assertIsNumeric($count);

        return (int) $count;
    }

    /** @return list<string> os ficheiros CSV guardados do utilizador */
    private static function files(User $user): array
    {
        $files = self::getContainer()->get(ImportFiles::class);
        $paths = [];
        foreach (self::db()->fetchFirstColumn('SELECT id FROM import_batch WHERE user_id = :id', ['id' => $user->getId()->toRfc4122()]) as $id) {
            self::assertIsString($id);
            $paths[] = $files->path(Uuid::fromString($id));
        }

        return $paths;
    }

    public function testDeletesEverythingOfTheUserAndNothingOfTheOthers(): void
    {
        $alice = $this->userWithEverything();
        $bob = $this->userWithEverything();
        $before = self::rowsOf($bob);
        self::assertNotContains(0, $before, 'o teste tem de encher todas as tabelas: '.json_encode($before));
        $orphans = fn (): array => [self::countRows('SELECT COUNT(*) FROM import_row'), self::countRows('SELECT COUNT(*) FROM goal_contribution')];
        [$rows, $contributions] = $orphans();
        [$aliceFile] = self::files($alice);
        [$bobFile] = self::files($bob);
        self::assertFileExists($aliceFile);

        $this->send($alice, 'DELETE', self::URI, ['password' => self::PASSWORD]);

        self::assertResponseStatusCodeSame(204);
        self::assertSame([0], array_values(array_unique(self::rowsOf($alice))), (string) json_encode(self::rowsOf($alice)));
        self::assertFileDoesNotExist($aliceFile);
        self::assertSame($before, self::rowsOf($bob));
        self::assertFileExists($bobFile);
        self::assertSame([$rows / 2, $contributions / 2], $orphans());

        // a sessão acabou e o email fica livre
        $this->client->request('GET', self::URI);
        self::assertResponseStatusCodeSame(401);
        $this->client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $alice->getEmail(), 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(401);
    }

    public function testNeedsTheCurrentPassword(): void
    {
        $user = $this->userWithEverything();
        $before = self::rowsOf($user);

        foreach (['errada-errada-1' => 'Wrong password.', '' => 'This value should not be blank.'] as $password => $error) {
            $this->send($user, 'DELETE', self::URI, ['password' => $password]);
            self::assertResponseStatusCodeSame(422);
            self::assertSame(['password' => [$error]], self::json($this->client)['errors']);
        }
        $this->send($user, 'DELETE', self::URI, ['password' => self::PASSWORD], csrf: false);
        self::assertResponseStatusCodeSame(403);

        self::assertSame($before, self::rowsOf($user));
    }

    /** Quem encontra uma sessão aberta não pode ficar a adivinhar a palavra-passe. */
    public function testPasswordGuessesAreLimited(): void
    {
        $user = $this->userWithEverything();
        for ($i = 1; $i <= 5; ++$i) {
            $this->send($user, 'DELETE', self::URI, ['password' => 'errada-errada-1']);
            self::assertResponseStatusCodeSame(422);
        }

        $this->send($user, 'DELETE', self::URI, ['password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHasHeader('Retry-After');
    }

    public function testNothingIsDeletedWhenAStepFails(): void
    {
        $user = $this->userWithEverything();
        $before = self::rowsOf($user);
        [$file] = self::files($user);
        $this->client->disableReboot();
        self::getContainer()->get(EventDispatcherInterface::class)->addListener(UserDeleting::class, static function (): never {
            throw new \RuntimeException('Step failed.');
        }, -100);

        $this->send($user, 'DELETE', self::URI, ['password' => self::PASSWORD]);

        self::assertResponseStatusCodeSame(500);
        self::assertSame($before, self::rowsOf($user));
        self::assertFileExists($file);
    }
}
