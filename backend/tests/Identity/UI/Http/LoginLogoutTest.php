<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class LoginLogoutTest extends WebTestCase
{
    private const PASSWORD = 'Teste-Segura-123!';

    private static function registerUser(KernelBrowser $client): string
    {
        $email = 'login-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(201);

        return $email;
    }

    public function testLoginThenMeThenLogout(): void
    {
        $client = static::createClient();
        $email = self::registerUser($client);

        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => strtoupper($email), 'password' => self::PASSWORD]);
        self::assertResponseIsSuccessful();

        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(200);

        $client->request('GET', '/api/v1/auth/csrf');
        self::assertResponseIsSuccessful();
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);

        $client->request('POST', '/api/v1/auth/logout', server: ['HTTP_X_CSRF_TOKEN' => $data['token']]);
        self::assertResponseStatusCodeSame(204);

        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testKeepSignedInMakesTheSessionCookiePersistent(): void
    {
        $client = static::createClient();
        $email = self::registerUser($client);

        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => self::PASSWORD, 'rememberMe' => true]);
        self::assertResponseIsSuccessful();
        self::assertGreaterThan(time() + 29 * 86400, self::sessionCookieExpiry($client));

        // cada pedido renova o prazo
        $client->request('GET', '/api/v1/me');
        self::assertResponseIsSuccessful();
        self::assertGreaterThan(time() + 29 * 86400, self::sessionCookieExpiry($client));
    }

    public function testWithoutKeepSignedInTheCookieEndsWithTheBrowser(): void
    {
        $client = static::createClient();
        $email = self::registerUser($client);

        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => self::PASSWORD, 'rememberMe' => false]);
        self::assertResponseIsSuccessful();
        self::assertSame(0, self::sessionCookieExpiry($client));
    }

    /** O prazo do cookie de sessão da última resposta; 0 é "até fechar o browser". */
    private static function sessionCookieExpiry(KernelBrowser $client): int
    {
        $name = $client->getRequest()->getSession()->getName();
        foreach ($client->getResponse()->headers->getCookies() as $cookie) {
            if ($cookie->getName() === $name) {
                return $cookie->getExpiresTime();
            }
        }

        return 0;
    }

    public function testWrongPasswordReturnsGeneric401(): void
    {
        $client = static::createClient();
        $email = self::registerUser($client);

        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => 'errada-errada-1']);
        self::assertResponseStatusCodeSame(401);
        self::assertStringContainsString('Invalid credentials.', (string) $client->getResponse()->getContent());
    }
}
