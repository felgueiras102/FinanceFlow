<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class RegisterControllerTest extends WebTestCase
{
    private static function uniqueEmail(): string
    {
        return 'ana-'.bin2hex(random_bytes(4)).'@example.test';
    }

    /**
     * @param array<string, string> $override
     *
     * @return array<string, string>
     */
    private static function payload(array $override = []): array
    {
        return array_merge([
            'email' => self::uniqueEmail(),
            'password' => 'Teste-Segura-123!',
            'timezone' => 'Europe/Lisbon',
            'locale' => 'pt-PT',
            'baseCurrency' => 'EUR',
        ], $override);
    }

    /** @return array<string, mixed> */
    private static function json(KernelBrowser $client): array
    {
        /** @var array<string, mixed> $data */
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);

        return $data;
    }

    public function testRegistersUser(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload());

        self::assertResponseStatusCodeSame(201);
        $body = self::json($client);
        self::assertArrayHasKey('id', $body);
        self::assertArrayNotHasKey('password', $body);
        self::assertArrayNotHasKey('passwordHash', $body);
    }

    public function testDuplicateEmailIgnoringCaseReturns409(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['email' => $email]));
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['email' => strtoupper($email)]));

        self::assertResponseStatusCodeSame(409);
    }

    public function testWeakPasswordReturns422(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['password' => 'curta']));

        self::assertResponseStatusCodeSame(422);
        $body = self::json($client);
        self::assertArrayHasKey('password', (array) $body['errors']);
    }

    public function testInvalidTimezoneReturns422(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['timezone' => 'Lisboa/Centro']));

        self::assertResponseStatusCodeSame(422);
        $body = self::json($client);
        self::assertArrayHasKey('timezone', (array) $body['errors']);
    }
}
