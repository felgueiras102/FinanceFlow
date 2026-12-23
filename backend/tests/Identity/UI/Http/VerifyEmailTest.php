<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Domain\UserRepository;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;
use Symfony\Component\Uid\Uuid;

final class VerifyEmailTest extends WebTestCase
{
    private const PASSWORD = 'Teste-Segura-123!';
    private const VERIFY_PATH = '/api/v1/auth/verify-email';
    private const RESEND_PATH = '/api/v1/auth/verify-email/resend';

    private static function register(KernelBrowser $client): string
    {
        $email = 'verify-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(202);

        return $email;
    }

    /** Devolve a query string do último link enviado; $sent é o total de emails enviados desde o início do teste. */
    private static function linkQuery(string $email, int $sent = 1): string
    {
        self::assertEmailCount($sent);
        $message = self::getMailerMessage($sent - 1);
        self::assertInstanceOf(Email::class, $message);
        self::assertEmailAddressContains($message, 'To', $email);
        self::assertSame(1, preg_match('#/verify-email\?(\S+)#', (string) $message->getTextBody(), $m));

        return $m[1];
    }

    /** Volta a assinar o link com outra validade: só a data muda, a assinatura continua correta. */
    private static function resign(string $query, int $expires): string
    {
        parse_str($query, $params);
        $signer = self::getContainer()->get('symfonycasts.verify_email.uri_signer');
        $signed = $signer->sign('http://localhost'.self::VERIFY_PATH.'?'.http_build_query([
            'id' => $params['id'],
            'token' => $params['token'],
            'expires' => $expires,
        ]), $expires);

        return (string) parse_url($signed, \PHP_URL_QUERY);
    }

    private static function post(KernelBrowser $client, string $path, string $query = ''): void
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);

        $client->jsonRequest('POST', $path, ['query' => $query], ['HTTP_X_CSRF_TOKEN' => $data['token']]);
    }

    private static function login(KernelBrowser $client, string $email): void
    {
        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);
        $client->loginUser($user, 'api');   // uma sessão aberta antes de o login exigir o email confirmado
    }

    private static function verifiedAt(string $email): ?\DateTimeImmutable
    {
        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);

        return $user->getEmailVerifiedAt();
    }

    public function testValidLinkVerifiesEmail(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $query = self::linkQuery($email);
        self::assertNull(self::verifiedAt($email));

        self::post($client, self::VERIFY_PATH, $query);

        self::assertResponseStatusCodeSame(204);
        self::assertNotNull(self::verifiedAt($email));
    }

    public function testTamperedLinkIsRejected(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $tampered = (string) preg_replace('/expires=\d+/', 'expires='.(time() + 999999), self::linkQuery($email));

        self::post($client, self::VERIFY_PATH, $tampered);

        self::assertResponseStatusCodeSame(400);
        self::assertNull(self::verifiedAt($email));
    }

    public function testExpiredLinkIsRejected(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $query = self::linkQuery($email);

        self::post($client, self::VERIFY_PATH, self::resign($query, time() - 60));
        self::assertResponseStatusCodeSame(400);
        self::assertNull(self::verifiedAt($email));

        // controlo: o mesmo link, dentro da validade, é aceite
        self::post($client, self::VERIFY_PATH, self::resign($query, time() + 60));
        self::assertResponseStatusCodeSame(204);
    }

    public function testUnknownUserAndMalformedLinkAreRejected(): void
    {
        $client = static::createClient();
        foreach (['', 'id=abc', 'id[]=abc', 'id='.Uuid::v7()] as $query) {
            self::post($client, self::VERIFY_PATH, $query);
            self::assertResponseStatusCodeSame(400);
            self::assertStringContainsString('Invalid or expired verification link.', (string) $client->getResponse()->getContent());
        }
    }

    public function testResendRequiresLogin(): void
    {
        $client = static::createClient();
        self::post($client, self::RESEND_PATH);

        self::assertResponseStatusCodeSame(401);
    }

    public function testResendSendsNewLinkUntilRateLimit(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email);

        for ($i = 1; $i <= 3; ++$i) {
            self::post($client, self::RESEND_PATH);
            self::assertResponseStatusCodeSame(202);
            self::linkQuery($email, 1 + $i);   // o primeiro email é o do registo
        }

        self::post($client, self::RESEND_PATH);
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHasHeader('Retry-After');
        self::assertEmailCount(4);
    }

    public function testResendDoesNothingWhenAlreadyVerified(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::post($client, self::VERIFY_PATH, self::linkQuery($email));
        self::login($client, $email);

        self::post($client, self::RESEND_PATH);

        self::assertResponseStatusCodeSame(204);
        self::assertEmailCount(1);   // só o do registo
    }

    public function testRegistrationSucceedsWhenMailServerFails(): void
    {
        $client = static::createClient();
        $mailer = $this->createMock(MailerInterface::class);
        $mailer->expects(self::once())->method('send')->willThrowException(new TransportException('SMTP down'));
        self::getContainer()->set(MailerInterface::class, $mailer);

        self::register($client);
    }
}
