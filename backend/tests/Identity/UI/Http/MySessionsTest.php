<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Application\SessionRevoker;
use App\Identity\Domain\UserRepository;
use App\Tests\Support\RegistersUsers;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\BrowserKit\Cookie;
use Symfony\Component\Uid\Uuid;

final class MySessionsTest extends WebTestCase
{
    use RegistersUsers;

    private const PASSWORD = 'Teste-Segura-123!';
    private const PATH = '/api/v1/me/sessions';

    private static function register(KernelBrowser $client): string
    {
        $email = 'sess-'.bin2hex(random_bytes(4)).'@example.test';
        self::registerVerified($client, $email, self::PASSWORD);

        return $email;
    }

    private static function login(KernelBrowser $client, string $email): void
    {
        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseIsSuccessful();
    }

    /** @return array<mixed> */
    private static function json(KernelBrowser $client): array
    {
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    /** @return array<string, bool> ID público de cada sessão => é a atual */
    private static function sessions(KernelBrowser $client): array
    {
        $client->request('GET', self::PATH);
        self::assertResponseIsSuccessful();
        $sessions = [];
        foreach (self::json($client) as $item) {
            self::assertIsArray($item);
            self::assertEqualsCanonicalizing(['id', 'createdAt', 'lastSeenAt', 'userAgent', 'current'], array_keys($item));
            self::assertIsString($item['id']);
            self::assertIsBool($item['current']);
            $sessions[$item['id']] = $item['current'];
        }

        return $sessions;
    }

    private static function mutate(KernelBrowser $client, string $method, string $path): void
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $token = self::json($client)['token'];
        self::assertIsString($token);
        $client->request($method, $path, server: ['HTTP_X_CSRF_TOKEN' => $token]);
    }

    /**
     * Troca de browser: devolve os cookies do atual e passa a usar os indicados.
     *
     * @param list<Cookie> $cookies
     *
     * @return list<Cookie>
     */
    private static function switchBrowser(KernelBrowser $client, array $cookies = []): array
    {
        $previous = array_values($client->getCookieJar()->all());
        $client->getCookieJar()->clear();
        foreach ($cookies as $cookie) {
            $client->getCookieJar()->set($cookie);
        }

        return $previous;
    }

    private static function assertMeStatus(KernelBrowser $client, int $status): void
    {
        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame($status);
    }

    public function testRevokedSessionCookieStopsWorking(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        $browserA = self::switchBrowser($client);
        self::login($client, $email);

        $sessions = self::sessions($client);
        self::assertCount(2, $sessions);
        $other = array_search(false, $sessions, true);
        self::assertIsString($other);

        self::mutate($client, 'DELETE', self::PATH.'/'.$other);
        self::assertResponseStatusCodeSame(204);
        self::assertSame([true], array_values(self::sessions($client)));

        self::switchBrowser($client, $browserA);
        self::assertMeStatus($client, 401);
    }

    public function testCannotRevokeAnotherUsersSession(): void
    {
        $client = static::createClient();
        self::login($client, self::register($client));
        $victimSession = array_key_first(self::sessions($client));
        $victim = self::switchBrowser($client);

        self::login($client, self::register($client));
        self::mutate($client, 'DELETE', self::PATH.'/'.$victimSession);
        self::assertResponseStatusCodeSame(404);

        self::switchBrowser($client, $victim);
        self::assertMeStatus($client, 200);
    }

    public function testUnknownOrMalformedIdReturns404(): void
    {
        $client = static::createClient();
        self::login($client, self::register($client));

        foreach ([(string) Uuid::v7(), 'abc'] as $id) {
            self::mutate($client, 'DELETE', self::PATH.'/'.$id);
            self::assertResponseStatusCodeSame(404);
        }
    }

    public function testCanRevokeCurrentSession(): void
    {
        $client = static::createClient();
        self::login($client, self::register($client));

        self::mutate($client, 'DELETE', self::PATH.'/'.array_key_first(self::sessions($client)));
        self::assertResponseStatusCodeSame(204);

        self::assertMeStatus($client, 401);
    }

    public function testRequiresLogin(): void
    {
        $client = static::createClient();
        $client->request('GET', self::PATH);

        self::assertResponseStatusCodeSame(401);
    }

    public function testLoginAgainInSameBrowserKeepsOneSession(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        self::login($client, $email);

        self::assertSame([true], array_values(self::sessions($client)));
    }

    public function testLoginWithAnotherAccountEndsPreviousSession(): void
    {
        $client = static::createClient();
        $first = self::register($client);
        $second = self::register($client);
        self::login($client, $first);
        self::login($client, $second);
        self::assertCount(1, self::sessions($client));

        self::switchBrowser($client);
        self::login($client, $first);
        self::assertSame([true], array_values(self::sessions($client)));
    }

    public function testLogoutRemovesSessionFromList(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        self::mutate($client, 'POST', '/api/v1/auth/logout');
        self::assertResponseStatusCodeSame(204);

        self::login($client, $email);
        self::assertSame([true], array_values(self::sessions($client)));
    }

    public function testIdleSessionsAreNotListed(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        self::getContainer()->get(Connection::class)->executeStatement(
            'UPDATE user_session SET last_seen_at = :old WHERE user_id = (SELECT id FROM app_user WHERE email = :e)',
            ['old' => (new \DateTimeImmutable('-1 hour'))->format('Y-m-d H:i:s'), 'e' => $email],
        );
        self::switchBrowser($client);
        self::login($client, $email);

        self::assertSame([true], array_values(self::sessions($client)));
    }

    public function testRevokeAllForEndsEverySession(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        $browserA = self::switchBrowser($client);
        self::login($client, $email);

        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);
        self::getContainer()->get(SessionRevoker::class)->revokeAllFor($user);

        self::assertMeStatus($client, 401);
        self::switchBrowser($client, $browserA);
        self::assertMeStatus($client, 401);
    }

    /** Uma sessão "Manter sessão iniciada" dura 30 dias: listar as sessões não a pode terminar. */
    public function testListingKeepsRememberedSessions(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        $remembered = self::switchBrowser($client);
        $db = self::getContainer()->get(Connection::class);
        $db->executeStatement(
            'UPDATE user_session SET last_seen_at = :old, created_at = :old WHERE user_id = (SELECT id FROM app_user WHERE email = :e)',
            ['old' => (new \DateTimeImmutable('-2 days'))->format('Y-m-d H:i:s'), 'e' => $email],
        );
        // nos testes as sessões não vão para a base de dados: a linha que o PdoSessionHandler teria gravado
        $db->executeStatement(
            "INSERT INTO sessions (sess_id, sess_data, sess_lifetime, sess_time)
             SELECT session_id, '', :expires, :written FROM user_session WHERE user_id = (SELECT id FROM app_user WHERE email = :e)",
            ['expires' => time() + 28 * 86400, 'written' => time() - 2 * 86400, 'e' => $email],
        );
        self::login($client, $email);

        self::assertCount(2, self::sessions($client));
        self::switchBrowser($client, $remembered);
        self::assertMeStatus($client, 200);
    }

    public function testExpiredRememberedSessionsAreNotListed(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);
        self::switchBrowser($client);
        $db = self::getContainer()->get(Connection::class);
        $db->executeStatement(
            'UPDATE user_session SET last_seen_at = :old, created_at = :old WHERE user_id = (SELECT id FROM app_user WHERE email = :e)',
            ['old' => (new \DateTimeImmutable('-31 days'))->format('Y-m-d H:i:s'), 'e' => $email],
        );
        $db->executeStatement(
            "INSERT INTO sessions (sess_id, sess_data, sess_lifetime, sess_time)
             SELECT session_id, '', :expires, :written FROM user_session WHERE user_id = (SELECT id FROM app_user WHERE email = :e)",
            ['expires' => time() - 86400, 'written' => time() - 31 * 86400, 'e' => $email],
        );
        self::login($client, $email);

        self::assertSame([true], array_values(self::sessions($client)));
    }
}
