<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http;

use App\Shared\UI\Http\SecurityHeadersListener;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class SecurityHeadersTest extends WebTestCase
{
    private const string FRONTEND = 'http://localhost:5173';

    public function testApiResponsesHaveSecurityHeaders(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/v1/health');

        self::assertResponseHeaderSame('X-Content-Type-Options', 'nosniff');
        self::assertResponseHeaderSame('Referrer-Policy', 'strict-origin-when-cross-origin');
        self::assertResponseHeaderSame('X-Frame-Options', 'DENY');
        self::assertResponseHeaderSame('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        self::assertResponseHeaderSame('Content-Security-Policy', SecurityHeadersListener::API_CSP);
        // em HTTP o HSTS não serve para nada
        self::assertResponseNotHasHeader('Strict-Transport-Security');
    }

    public function testErrorResponsesAlsoHaveTheHeaders(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/v1/accounts');   // sem sessão: 401

        self::assertResponseStatusCodeSame(401);
        self::assertResponseHeaderSame('X-Content-Type-Options', 'nosniff');
        self::assertResponseHeaderSame('Content-Security-Policy', SecurityHeadersListener::API_CSP);
    }

    public function testHstsOnHttps(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/v1/health', server: ['HTTPS' => 'on']);

        self::assertResponseHeaderSame('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    public function testCorsPreflightOnlyForTheFrontendOrigin(): void
    {
        $client = static::createClient();
        $client->request('OPTIONS', '/api/v1/accounts', server: [
            'HTTP_ORIGIN' => self::FRONTEND,
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
            'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'content-type, x-csrf-token',
        ]);

        self::assertResponseIsSuccessful();
        self::assertResponseHeaderSame('Access-Control-Allow-Origin', self::FRONTEND);
        self::assertResponseHeaderSame('Access-Control-Allow-Credentials', 'true');
        self::assertStringContainsStringIgnoringCase('x-csrf-token', (string) $client->getResponse()->headers->get('Access-Control-Allow-Headers'));

        $client->request('OPTIONS', '/api/v1/accounts', server: [
            'HTTP_ORIGIN' => 'https://evil.example',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        ]);

        self::assertSame([], array_values(array_filter(
            array_keys($client->getResponse()->headers->all()),
            static fn (string $name): bool => str_starts_with($name, 'access-control-'),
        )));
    }

    public function testSimpleRequestFromAnotherOriginGetsNoCorsHeaders(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/v1/health', server: ['HTTP_ORIGIN' => 'https://evil.example']);

        self::assertResponseNotHasHeader('Access-Control-Allow-Origin');
    }
}
