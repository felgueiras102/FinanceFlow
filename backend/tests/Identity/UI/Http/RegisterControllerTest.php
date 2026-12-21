<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\Event\UserRegistering;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\EventDispatcher\EventDispatcherInterface;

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

    public function testRegisteringLogsInAndKeepsTheName(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['name' => '  Ana   Silva ']));
        self::assertResponseStatusCodeSame(201);

        // a sessão já está aberta: segue para o painel sem novo login
        $client->request('GET', '/api/v1/me');
        self::assertResponseIsSuccessful();
        self::assertSame('Ana Silva', self::json($client)['name']);
        self::assertFalse(self::json($client)['emailVerified']);
    }

    public function testDuplicateEmailIgnoringCaseReturns409(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['email' => $email]));
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['email' => strtoupper($email)]));

        self::assertResponseStatusCodeSame(409);
    }

    public function testNothingIsSavedOrSentWhenAListenerFails(): void
    {
        $client = static::createClient();
        $payload = self::payload();
        // prioridade negativa: falha depois de as categorias predefinidas serem gravadas
        self::getContainer()->get(EventDispatcherInterface::class)->addListener(UserRegistering::class, static function (): never {
            throw new \RuntimeException('Listener failed.');
        }, -100);

        $client->jsonRequest('POST', '/api/v1/auth/register', $payload);
        self::assertResponseStatusCodeSame(500);
        self::assertEmailCount(0);

        // o segundo pedido usa um kernel novo, sem o listener: o email continua livre
        $client->jsonRequest('POST', '/api/v1/auth/register', $payload);
        self::assertResponseStatusCodeSame(201);
    }

    public function testOnlyUserRegisteringRunsInsideTheTransaction(): void
    {
        $client = static::createClient();
        $connection = self::getContainer()->get(Connection::class);
        $dispatcher = self::getContainer()->get(EventDispatcherInterface::class);
        $inTransaction = [];
        foreach ([UserRegistering::class, UserRegistered::class] as $event) {
            $dispatcher->addListener($event, static function () use ($connection, $event, &$inTransaction): void {
                $inTransaction[$event] = $connection->isTransactionActive();
            });
        }

        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload());

        self::assertResponseStatusCodeSame(201);
        self::assertSame([UserRegistering::class => true, UserRegistered::class => false], $inTransaction);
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
