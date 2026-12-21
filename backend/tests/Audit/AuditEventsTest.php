<?php

declare(strict_types=1);

namespace App\Tests\Audit;

use App\Audit\Domain\AuditEvent;
use App\Identity\Domain\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Mime\Email;

final class AuditEventsTest extends WebTestCase
{
    private const PASSWORD = 'Antiga-Segura-123!';
    private const NEW_PASSWORD = 'Nova-Segura-456!!';

    private static function register(KernelBrowser $client): string
    {
        $email = 'audit-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(201);

        return $email;
    }

    private static function login(KernelBrowser $client, string $email, string $password = self::PASSWORD): void
    {
        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => $password]);
    }

    /** @param array<string, string> $json */
    private static function send(KernelBrowser $client, string $method, string $path, array $json = []): void
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);
        $client->jsonRequest($method, $path, $json, ['HTTP_X_CSRF_TOKEN' => $data['token']]);
    }

    /** @return list<AuditEvent> */
    private static function events(string $email, string $action): array
    {
        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);

        return self::getContainer()->get(EntityManagerInterface::class)
            ->getRepository(AuditEvent::class)
            ->findBy(['userId' => $user->getId(), 'action' => $action]);
    }

    public function testPasswordChangeCreatesEventWithoutSecrets(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::send($client, 'POST', '/api/v1/auth/password-reset/request', ['email' => $email]);
        $message = self::getMailerMessage(1);   // o primeiro email é o da verificação, enviado no registo
        self::assertInstanceOf(Email::class, $message);
        self::assertSame(1, preg_match('#/reset-password\?token=(\S+)#', (string) $message->getTextBody(), $m));
        self::assertCount(0, self::events($email, 'password.changed'));

        self::send($client, 'POST', '/api/v1/auth/password-reset/confirm', ['token' => $m[1], 'password' => self::NEW_PASSWORD]);

        self::assertResponseStatusCodeSame(204);
        $events = self::events($email, 'password.changed');
        self::assertCount(1, $events);
        self::assertSame([], $events[0]->getChanges());
    }

    public function testLoginAndLogoutCreateEvents(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        // o registo já abre a sessão: também conta como entrada
        self::assertCount(1, self::events($email, 'auth.login'));

        self::login($client, $email, 'errada-errada-1');
        self::assertResponseStatusCodeSame(401);
        self::assertCount(1, self::events($email, 'auth.login'));

        self::login($client, $email);
        self::assertResponseIsSuccessful();
        self::assertCount(2, self::events($email, 'auth.login'));
        self::assertCount(0, self::events($email, 'auth.logout'));

        self::send($client, 'POST', '/api/v1/auth/logout');
        self::assertResponseStatusCodeSame(204);
        self::assertCount(1, self::events($email, 'auth.logout'));
    }

    public function testProfileUpdateRecordsOnlyChangedFields(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);

        self::send($client, 'PATCH', '/api/v1/me', ['timezone' => 'Europe/Madrid', 'locale' => 'pt-PT']);
        self::assertResponseIsSuccessful();

        $events = self::events($email, 'profile.updated');
        self::assertCount(1, $events);
        self::assertSame(['timezone' => ['from' => 'Europe/Lisbon', 'to' => 'Europe/Madrid']], $events[0]->getChanges());
    }

    public function testProfileUpdateWithoutChangesCreatesNoEvent(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);

        self::send($client, 'PATCH', '/api/v1/me', ['timezone' => 'Europe/Lisbon']);
        self::assertResponseIsSuccessful();

        self::assertCount(0, self::events($email, 'profile.updated'));
    }
}
