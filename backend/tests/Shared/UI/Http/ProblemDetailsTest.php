<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http;

use Psr\Log\AbstractLogger;
use Psr\Log\LogLevel;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ProblemDetailsTest extends WebTestCase
{
    public function testUnknownRouteReturnsProblemDetails404(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/v1/does-not-exist');

        self::assertResponseStatusCodeSame(404);
        self::assertResponseHeaderSame('content-type', 'application/problem+json');
        $body = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($body);
        self::assertSame('Not Found', $body['title']);
        self::assertSame(404, $body['status']);
        self::assertSame('/api/v1/does-not-exist', $body['instance']);
    }

    public function testInvalidPayloadReturns422WithFieldErrors(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/_test/validation', ['name' => '', 'email' => 'not-an-email']);

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('content-type', 'application/problem+json');
        $body = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($body);
        self::assertIsArray($body['errors']);
        self::assertArrayHasKey('name', $body['errors']);
        self::assertArrayHasKey('email', $body['errors']);
    }

    public function testValidPayloadPasses(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/_test/validation', ['name' => 'Ana', 'email' => 'ana@example.test']);

        self::assertResponseStatusCodeSame(201);
    }

    public function testDomainErrorsAreLoggedAsWarnings(): void
    {
        $client = static::createClient();
        $logger = new class extends AbstractLogger {
            /** @var list<mixed> */
            public array $levels = [];

            public function log($level, string|\Stringable $message, array $context = []): void
            {
                if (($context['exception'] ?? null) instanceof \DomainException) {
                    $this->levels[] = $level;
                }
            }
        };
        self::getContainer()->set('logger', $logger);

        $client->request('GET', '/_test/domain-error');

        self::assertResponseStatusCodeSame(422);
        self::assertSame([LogLevel::WARNING], $logger->levels);
    }
}
