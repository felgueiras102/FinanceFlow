<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http;

use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ApiCsrfListenerTest extends WebTestCase
{
    private static function login(KernelBrowser $client): void
    {
        $email = 'csrf-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => 'Teste-Segura-123!']);
        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => 'Teste-Segura-123!']);
        self::assertResponseIsSuccessful();
    }

    private static function csrfToken(KernelBrowser $client): string
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);

        return $data['token'];
    }

    public function testAuthenticatedPostWithoutTokenIs403(): void
    {
        $client = static::createClient();
        self::login($client);

        $client->request('POST', '/api/v1/auth/logout');
        self::assertResponseStatusCodeSame(403);

        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(200);
    }

    public function testAuthenticatedPostWithValidTokenWorks(): void
    {
        $client = static::createClient();
        self::login($client);
        $token = self::csrfToken($client);

        $client->request('POST', '/api/v1/auth/logout', server: ['HTTP_X_CSRF_TOKEN' => $token]);
        self::assertResponseStatusCodeSame(204);
    }

    public function testWrongTokenIs403(): void
    {
        $client = static::createClient();
        self::login($client);

        $client->request('POST', '/api/v1/auth/logout', server: ['HTTP_X_CSRF_TOKEN' => 'forjado']);
        self::assertResponseStatusCodeSame(403);
    }
}
