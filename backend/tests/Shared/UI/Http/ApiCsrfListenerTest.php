<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http;

use App\Tests\Support\RegistersUsers;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ApiCsrfListenerTest extends WebTestCase
{
    use RegistersUsers;

    private static function login(KernelBrowser $client): void
    {
        $email = 'csrf-'.bin2hex(random_bytes(4)).'@example.test';
        self::registerVerified($client, $email, 'Teste-Segura-123!');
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

    /** O router descodifica o caminho: "/api/%761/me" chega ao mesmo controller que "/api/v1/me". */
    public function testEncodedPathStillNeedsTheToken(): void
    {
        $client = static::createClient();
        self::login($client);

        $client->jsonRequest('PATCH', '/api/%761/me', ['timezone' => 'Europe/Madrid']);
        self::assertResponseStatusCodeSame(403);
    }

    /** Um link ou uma imagem noutro site não pode terminar a sessão. */
    public function testLogoutOnlyAcceptsPost(): void
    {
        $client = static::createClient();
        self::login($client);

        $client->request('GET', '/api/v1/auth/logout');
        self::assertResponseStatusCodeSame(405);

        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(200);
    }

    /** O Postgres não guarda o carácter NUL: sem isto, qualquer texto com ele dava 500. */
    public function testNulCharactersAreRejected(): void
    {
        $client = static::createClient();
        self::login($client);
        $token = self::csrfToken($client);

        $client->jsonRequest('PATCH', '/api/v1/me', ['name' => "Ana\0"], ['HTTP_X_CSRF_TOKEN' => $token]);
        self::assertResponseStatusCodeSame(400);
        $client->request('GET', '/api/v1/transactions?q=%00');
        self::assertResponseStatusCodeSame(400);

        // a barra escapada é texto normal, não um NUL
        $client->jsonRequest('PATCH', '/api/v1/me', ['name' => 'Ana \u0000'], ['HTTP_X_CSRF_TOKEN' => $token]);
        self::assertResponseIsSuccessful();
    }
}
