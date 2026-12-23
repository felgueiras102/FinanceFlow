<?php

declare(strict_types=1);

namespace App\Tests\Demo;

use App\Demo\Application\DemoSeeder;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Recurrence\Frequency;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\TransactionType;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

final class DemoSeedCommandTest extends WebTestCase
{
    use ClockSensitiveTrait;

    /** @param array<string, string|bool> $options */
    private static function seed(array $options = []): CommandTester
    {
        if (!self::$booted) {
            self::bootKernel();
        }
        self::assertNotNull(self::$kernel);
        $tester = new CommandTester((new Application(self::$kernel))->find('app:demo:seed'));
        $tester->execute($options);

        return $tester;
    }

    private static function db(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    private static function scalar(string $sql): mixed
    {
        return self::db()->fetchOne($sql, ['email' => DemoSeeder::EMAIL]);
    }

    public function testCreatesTwelveMonthsOfDataAndTheDemoUserCanSignIn(): void
    {
        $client = static::createClient();
        // o --until manda, mesmo que ainda não tenha chegado
        self::mockTime('2026-12-23 10:00:00');
        $tester = self::seed(['--until' => '2026-12-31']);

        $tester->assertCommandIsSuccessful($tester->getDisplay());
        self::assertEmailCount(0);   // o endereço não existe: um email só voltava para trás
        self::assertSame(3, self::scalar('SELECT count(*) FROM account a JOIN app_user u ON u.id = a.user_id WHERE u.email = :email'));
        self::assertSame(12, self::scalar("SELECT count(DISTINCT to_char(transaction_date, 'YYYY-MM')) FROM transaction t JOIN app_user u ON u.id = t.user_id WHERE u.email = :email"));
        self::assertSame('2026-01-01', self::scalar('SELECT min(transaction_date)::text FROM transaction t JOIN app_user u ON u.id = t.user_id WHERE u.email = :email'));
        foreach (['Salário', 'Renda', 'Internet fibra'] as $rule) {
            self::assertSame(12, self::db()->fetchOne('SELECT count(*) FROM transaction t JOIN app_user u ON u.id = t.user_id WHERE u.email = ? AND t.description = ? AND t.recurrence_rule_id IS NOT NULL', [DemoSeeder::EMAIL, $rule]), $rule);
        }

        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => DemoSeeder::EMAIL, 'password' => DemoSeeder::PASSWORD]);
        self::assertResponseIsSuccessful();
        $client->request('GET', '/api/v1/accounts?asOf=2026-12-31');
        /** @var list<array{name: string, balance: string}> $accounts */
        $accounts = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        foreach ($accounts as $account) {
            self::assertGreaterThan(0.0, (float) $account['balance'], $account['name']);
        }
    }

    public function testRefusesToRunTwiceWithoutReset(): void
    {
        self::seed(['--until' => '2026-12-31']);
        $before = self::fingerprint();

        $tester = self::seed(['--until' => '2026-12-31']);

        self::assertSame(Command::FAILURE, $tester->getStatusCode());
        self::assertStringContainsString('--reset', $tester->getDisplay());
        self::assertSame($before, self::fingerprint());
    }

    public function testResetWithTheSameEndDateGivesTheSameData(): void
    {
        self::seed(['--until' => '2026-12-31']);
        $before = self::fingerprint();
        self::assertGreaterThan(250, \count($before));

        self::seed(['--reset' => true, '--until' => '2026-12-31'])->assertCommandIsSuccessful();

        self::assertSame($before, self::fingerprint());
    }

    public function testDailyResetsOnlyOncePerDay(): void
    {
        $userId = 'SELECT id FROM app_user WHERE email = :email';
        self::seed(['--daily' => true])->assertCommandIsSuccessful();
        $first = self::scalar($userId);
        self::assertNotFalse($first);

        // o servidor da demonstração adormece e acorda várias vezes por dia: quem lá está não perde a sessão
        self::seed(['--daily' => true])->assertCommandIsSuccessful();
        self::assertSame($first, self::scalar($userId));

        self::db()->executeStatement("UPDATE app_user SET created_at = created_at - interval '1 day' WHERE email = ?", [DemoSeeder::EMAIL]);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::seed(['--daily' => true])->assertCommandIsSuccessful();
        self::assertNotSame($first, self::scalar($userId));
    }

    public function testResetLeavesOtherUsersAlone(): void
    {
        self::bootKernel();
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $user = new User('outra-'.bin2hex(random_bytes(4)).'@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');
        self::getContainer()->get(UserRepository::class)->save($user);
        $account = new Account($user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $category = new Category($user, 'Casa', CategoryKind::EXPENSE);
        // com ocorrências em atraso: gerá-las é trabalho do worker, não do seed
        $rule = new RecurrenceRule($user, $account, $category, TransactionType::EXPENSE, Money::of('5', 'EUR'), 'Renda',
            Frequency::MONTHLY, 1, 1, new \DateTimeImmutable('2026-01-01'), null, new OccurrenceCalculator());
        foreach ([$account, $category, $rule] as $entity) {
            $em->persist($entity);
        }
        $em->flush();

        self::seed(['--until' => '2026-12-31']);
        self::seed(['--reset' => true, '--until' => '2026-12-31'])->assertCommandIsSuccessful();

        $id = [$user->getId()->toRfc4122()];
        self::assertSame(1, self::db()->fetchOne('SELECT count(*) FROM account WHERE user_id = ?', $id));
        self::assertSame(0, self::db()->fetchOne('SELECT count(*) FROM transaction WHERE user_id = ?', $id));
    }

    public function testRejectsAnInvalidEndDateWithoutTouchingTheData(): void
    {
        self::seed(['--until' => '2026-12-31']);
        $before = self::fingerprint();

        $tester = self::seed(['--reset' => true, '--until' => '2026-02-31']);

        self::assertSame(Command::INVALID, $tester->getStatusCode());
        self::assertSame($before, self::fingerprint());
    }

    /** @return list<array<string, mixed>> tudo o que se vê das transações, sem os ids */
    private static function fingerprint(): array
    {
        return self::db()->fetchAllAssociative(
            <<<'SQL'
                SELECT t.transaction_date, t.type, t.amount, t.description, a.name AS account, c.name AS category
                FROM transaction t
                JOIN app_user u ON u.id = t.user_id
                JOIN account a ON a.id = t.account_id
                LEFT JOIN category c ON c.id = t.category_id
                WHERE u.email = :email
                ORDER BY 1, 2, 3, 4, 5
                SQL,
            ['email' => DemoSeeder::EMAIL],
        );
    }
}
