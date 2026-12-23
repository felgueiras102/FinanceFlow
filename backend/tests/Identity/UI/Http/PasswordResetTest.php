<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Infrastructure\Doctrine\DoctrineResetPasswordRequestRepository;
use App\Tests\Support\FakeLeakedPasswords;
use App\Tests\Support\RegistersUsers;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

final class PasswordResetTest extends WebTestCase
{
    use RegistersUsers;

    private const OLD = 'Antiga-Segura-123!';
    private const NEW = 'Nova-Segura-456!!';
    private const REQUEST_PATH = '/api/v1/auth/password-reset/request';
    private const CONFIRM_PATH = '/api/v1/auth/password-reset/confirm';

    private static function register(KernelBrowser $client): string
    {
        $email = 'reset-'.bin2hex(random_bytes(4)).'@example.test';
        self::registerVerified($client, $email, self::OLD);

        return $email;
    }

    private static function login(KernelBrowser $client, string $email, string $password): void
    {
        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => $password]);
    }

    /** @param array<string, string> $body */
    private static function post(KernelBrowser $client, string $path, array $body): void
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);

        $client->jsonRequest('POST', $path, $body, ['HTTP_X_CSRF_TOKEN' => $data['token']]);
    }

    private static function requestToken(KernelBrowser $client, string $email): string
    {
        self::post($client, self::REQUEST_PATH, ['email' => $email]);
        self::assertResponseStatusCodeSame(202);
        self::assertEmailCount(2);   // o primeiro email é o da verificação, enviado no registo
        $message = self::getMailerMessage(1);
        self::assertInstanceOf(Email::class, $message);
        self::assertEmailAddressContains($message, 'To', $email);
        self::assertSame(1, preg_match('#/reset-password\?token=(\S+)#', (string) $message->getTextBody(), $m));

        return $m[1];
    }

    private static function pendingRequests(string $email): int
    {
        $count = self::getContainer()->get(Connection::class)->fetchOne(
            'SELECT COUNT(*) FROM reset_password_request r JOIN app_user u ON u.id = r.user_id WHERE u.email = :e',
            ['e' => $email],
        );
        self::assertIsNumeric($count);

        return (int) $count;
    }

    public function testUnknownEmailAlsoReturns202WithoutEmail(): void
    {
        $client = static::createClient();
        self::post($client, self::REQUEST_PATH, ['email' => 'ninguem@example.test']);

        self::assertResponseStatusCodeSame(202);
        self::assertEmailCount(0);
    }

    public function testFullFlowAndTokenCannotBeReused(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $token = self::requestToken($client, $email);

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => self::NEW]);
        self::assertResponseStatusCodeSame(204);
        self::assertSame(0, self::pendingRequests($email));

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => 'Outra-Segura-789!']);
        self::assertResponseStatusCodeSame(400);

        self::login($client, $email, self::OLD);
        self::assertResponseStatusCodeSame(401);
        self::login($client, $email, self::NEW);
        self::assertResponseIsSuccessful();
    }

    public function testExpiredTokenIsRejected(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $token = self::requestToken($client, $email);

        $updated = self::getContainer()->get(Connection::class)->executeStatement(
            'UPDATE reset_password_request SET expires_at = :past WHERE user_id = (SELECT id FROM app_user WHERE email = :e)',
            ['past' => (new \DateTimeImmutable('-1 minute'))->format('Y-m-d H:i:s'), 'e' => $email],
        );
        self::assertSame(1, $updated);

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => self::NEW]);
        self::assertResponseStatusCodeSame(400);

        self::login($client, $email, self::OLD);
        self::assertResponseIsSuccessful();
    }

    public function testMalformedTokenIsRejected(): void
    {
        $client = static::createClient();
        self::post($client, self::CONFIRM_PATH, ['token' => 'abc', 'password' => self::NEW]);

        self::assertResponseStatusCodeSame(400);
    }

    public function testWeakPasswordReturns422AndKeepsToken(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $token = self::requestToken($client, $email);

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => 'curta']);
        self::assertResponseStatusCodeSame(422);

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => self::NEW]);
        self::assertResponseStatusCodeSame(204);
    }

    public function testLeakedPasswordReturns422(): void
    {
        $client = static::createClient();
        self::post($client, self::CONFIRM_PATH, ['token' => 'abc', 'password' => FakeLeakedPasswords::LEAKED]);

        self::assertResponseStatusCodeSame(422);
    }

    public function testConfirmEndsOpenSessions(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email, self::OLD);
        $client->request('GET', '/api/v1/me');
        self::assertResponseIsSuccessful();
        $openSession = $client->getCookieJar()->all();
        self::assertNotEmpty($openSession);

        // a recuperação é feita noutro browser, sem a sessão aberta
        $client->getCookieJar()->clear();
        $token = self::requestToken($client, $email);
        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => self::NEW]);
        self::assertResponseStatusCodeSame(204);
        self::assertSame(0, self::getContainer()->get(Connection::class)->fetchOne(
            'SELECT COUNT(*) FROM user_session s JOIN app_user u ON u.id = s.user_id WHERE u.email = :e',
            ['e' => $email],
        ));

        $client->getCookieJar()->clear();
        foreach ($openSession as $cookie) {
            $client->getCookieJar()->set($cookie);
        }
        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(401);
    }

    /** O link da recuperação também prova o acesso ao email. */
    public function testConfirmAlsoVerifiesTheEmail(): void
    {
        $client = static::createClient();
        $email = 'reset-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => self::OLD]);
        $token = self::requestToken($client, $email);

        self::post($client, self::CONFIRM_PATH, ['token' => $token, 'password' => self::NEW]);
        self::assertResponseStatusCodeSame(204);

        self::login($client, $email, self::NEW);
        self::assertResponseIsSuccessful();
    }

    public function testRepeatedRequestIsThrottledSilently(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::requestToken($client, $email);

        self::post($client, self::REQUEST_PATH, ['email' => $email]);
        self::assertResponseStatusCodeSame(202);
        self::assertEmailCount(2);
    }

    public function testMailFailureStillReturns202AndAllowsRetry(): void
    {
        $client = static::createClient();
        $client->disableReboot();   // mantém o mailer simulado entre pedidos
        $mailer = $this->createMock(MailerInterface::class);
        $mailer->expects(self::exactly(2))->method('send')->willThrowException(new TransportException('SMTP down'));
        self::getContainer()->set(MailerInterface::class, $mailer);
        $email = self::register($client);

        self::post($client, self::REQUEST_PATH, ['email' => $email]);

        self::assertResponseStatusCodeSame(202);
        self::assertSame(0, self::pendingRequests($email));
    }

    /** Dois pedidos ao mesmo tempo passam os dois na validação: só um pode ficar com o token. */
    public function testATokenCanOnlyBeClaimedOnce(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $token = self::requestToken($client, $email);
        $requests = self::getContainer()->get(DoctrineResetPasswordRequestRepository::class);

        self::assertTrue($requests->claim($token));
        self::assertSame(0, self::pendingRequests($email));
        self::assertFalse($requests->claim($token));
    }
}
