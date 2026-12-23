<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\Event\UserRegistering;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Tests\Support\FakeLeakedPasswords;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\EventDispatcher\EventDispatcherInterface;
use Symfony\Component\Mime\Email;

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

    /** @param array<string, string> $payload */
    private static function register(KernelBrowser $client, array $payload): string
    {
        $client->jsonRequest('POST', '/api/v1/auth/register', $payload);
        self::assertResponseStatusCodeSame(202);

        return (string) $client->getResponse()->getContent();
    }

    private static function login(KernelBrowser $client, string $email, string $password = 'Teste-Segura-123!'): void
    {
        $client->jsonRequest('POST', '/api/v1/auth/login', ['email' => $email, 'password' => $password]);
    }

    /** O texto do último email; $sent é o total enviado desde o início do teste. */
    private static function lastEmailText(string $to, int $sent = 1): string
    {
        self::assertEmailCount($sent);
        $message = self::getMailerMessage($sent - 1);
        self::assertInstanceOf(Email::class, $message);
        self::assertEmailAddressContains($message, 'To', $to);

        return (string) $message->getTextBody();
    }

    private static function user(string $email): User
    {
        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);

        return $user;
    }

    private static function verify(string $email): void
    {
        $user = self::user($email);
        $user->markEmailVerified(new \DateTimeImmutable());
        self::getContainer()->get(UserRepository::class)->save($user);
    }

    public function testCreatesTheAccountWithoutOpeningASession(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        self::assertSame('{}', self::register($client, self::payload(['email' => $email, 'name' => '  Ana   Silva '])));

        self::assertStringContainsString('/verify-email?', self::lastEmailText($email));
        self::assertSame('Ana Silva', self::user($email)->getName());
        $client->request('GET', '/api/v1/me');
        self::assertResponseStatusCodeSame(401);
    }

    /** Só o dono do email fica a saber que já tem conta: a resposta não muda. */
    public function testAnExistingAccountGetsTheSameResponseAndAWarningByEmail(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        $first = self::register($client, self::payload(['email' => $email, 'name' => 'Ana']));
        self::verify($email);

        $second = self::register($client, self::payload(['email' => strtoupper($email), 'name' => 'Outra', 'password' => 'Do-Atacante-123!']));

        self::assertSame($first, $second);
        self::assertSame([], $client->getResponse()->headers->getCookies());
        $text = self::lastEmailText($email, 2);
        self::assertStringContainsString('/forgot-password', $text);
        self::assertStringNotContainsString('/verify-email', $text);
        // a conta fica como estava
        self::assertSame('Ana', self::user($email)->getName());
        self::login($client, $email, 'Do-Atacante-123!');
        self::assertResponseStatusCodeSame(401);
        self::login($client, $email);
        self::assertResponseIsSuccessful();
    }

    /** Quem perdeu o link regista-se outra vez; a palavra-passe continua a ser a primeira. */
    public function testAnUnverifiedAccountGetsANewLinkAndKeepsItsPassword(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        self::register($client, self::payload(['email' => $email]));

        self::register($client, self::payload(['email' => $email, 'password' => 'Do-Atacante-123!']));

        self::assertStringContainsString('/verify-email?', self::lastEmailText($email, 2));
        self::verify($email);
        self::login($client, $email, 'Do-Atacante-123!');
        self::assertResponseStatusCodeSame(401);
        self::login($client, $email);
        self::assertResponseIsSuccessful();
    }

    /** Se o login dissesse "confirma o email", bastava registar e entrar para saber se a conta já existia. */
    public function testLoginBeforeVerifyingLooksLikeWrongCredentials(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        self::register($client, self::payload(['email' => $email]));

        self::login($client, $email);
        self::assertResponseStatusCodeSame(401);
        $unverified = (string) $client->getResponse()->getContent();
        self::login($client, self::uniqueEmail());
        self::assertResponseStatusCodeSame(401);
        self::assertSame($unverified, (string) $client->getResponse()->getContent());
    }

    /** O registo não serve para encher a caixa de correio de outra pessoa. */
    public function testRepeatedRegistrationsStopSendingEmailsSilently(): void
    {
        $client = static::createClient();
        $email = self::uniqueEmail();
        for ($i = 1; $i <= 3; ++$i) {
            self::register($client, self::payload(['email' => $email]));
            self::assertEmailCount($i);
        }

        self::register($client, self::payload(['email' => $email]));
        self::assertEmailCount(3);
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
        self::assertResponseStatusCodeSame(202);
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

        self::assertResponseStatusCodeSame(202);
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

    public function testLeakedPasswordReturns422(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['password' => FakeLeakedPasswords::LEAKED]));

        self::assertResponseStatusCodeSame(422);
        self::assertSame(['password' => ['This password appeared in a data breach. Choose another one.']], self::json($client)['errors']);
    }

    public function testInvalidTimezoneReturns422(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['timezone' => 'Lisboa/Centro']));

        self::assertResponseStatusCodeSame(422);
        $body = self::json($client);
        self::assertArrayHasKey('timezone', (array) $body['errors']);
    }

    /** Um formulário noutro site consegue enviar estes tipos sem preflight, e o registo não pede token CSRF. */
    public function testOnlyAcceptsJson(): void
    {
        $client = static::createClient();
        $client->request('POST', '/api/v1/auth/register', self::payload());
        self::assertResponseStatusCodeSame(415);

        $client->request('POST', '/api/v1/auth/register', server: ['CONTENT_TYPE' => 'text/plain'], content: (string) json_encode(self::payload()));
        self::assertResponseStatusCodeSame(415);
    }

    /** Um locale válido mas maior do que a coluna dava 500. */
    public function testTooLongLocaleReturns422(): void
    {
        $client = static::createClient();
        $client->jsonRequest('POST', '/api/v1/auth/register', self::payload(['locale' => 'yue_Hant_HK']));

        self::assertResponseStatusCodeSame(422);
        self::assertStringContainsString('locale', (string) $client->getResponse()->getContent());
    }
}
