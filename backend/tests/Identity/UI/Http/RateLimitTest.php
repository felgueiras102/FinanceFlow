<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Infrastructure\Security\KnownDevice;
use App\Tests\Support\RegistersUsers;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\BrowserKit\Cookie as BrowserCookie;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final class RateLimitTest extends WebTestCase
{
    use RegistersUsers;

    private const PASSWORD = 'Teste-Segura-123!';
    private const ATTEMPTS = 5;           // login_email_ip e login_device em rate_limiter.yaml
    private const EMAIL_LIMIT = 50;       // login_email
    private const IP_LIMIT = 100000;      // limites por IP no when@test de rate_limiter.yaml
    private const LOGIN = '/api/v1/auth/login';

    private static function uniqueEmail(): string
    {
        return 'limit-'.bin2hex(random_bytes(4)).'@example.test';
    }

    /** Os contadores ficam em cache entre execuções: cada teste usa um IP novo. */
    private static function uniqueIp(): string
    {
        return implode('.', [10, random_int(0, 255), random_int(0, 255), random_int(1, 254)]);
    }

    private static function register(KernelBrowser $client): string
    {
        $email = self::uniqueEmail();
        self::registerVerified($client, $email, self::PASSWORD);

        return $email;
    }

    private static function login(KernelBrowser $client, string $email, string $password, string $ip = '127.0.0.1'): void
    {
        $client->jsonRequest('POST', self::LOGIN, ['email' => $email, 'password' => $password], ['REMOTE_ADDR' => $ip]);
    }

    private static function consume(string $limiter, string $key, int $tokens): void
    {
        $factory = self::getContainer()->get('limiter.'.$limiter);
        self::assertInstanceOf(RateLimiterFactoryInterface::class, $factory);
        self::assertTrue($factory->create($key)->consume($tokens)->isAccepted());
    }

    private static function assertTooManyRequests(KernelBrowser $client): void
    {
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertGreaterThan(0, (int) $client->getResponse()->headers->get('Retry-After'));
        $body = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($body);
        self::assertSame(429, $body['status']);
        self::assertNotEmpty($body['detail']);
    }

    public function testTheSameIpIsBlockedAfterTooManyAttemptsForAnEmail(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $ip = self::uniqueIp();

        for ($i = 1; $i <= self::ATTEMPTS; ++$i) {
            self::login($client, $email, "errada-$i-xxxxx", $ip);
            self::assertResponseStatusCodeSame(401, "tentativa $i");
        }

        // N+1.ª tentativa: bloqueada mesmo com a palavra-passe certa e o email em maiúsculas
        self::login($client, strtoupper($email), self::PASSWORD, $ip);
        self::assertTooManyRequests($client);
    }

    /** Falhar de propósito com o email de outra pessoa não a impede de entrar, por muito que se insista. */
    public function testSomeoneElseCannotBlockTheOwner(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $attacker = self::uniqueIp();
        for ($i = 1; $i <= self::EMAIL_LIMIT + 5; ++$i) {
            self::login($client, $email, 'errada-errada-1', $attacker);
        }
        self::assertTooManyRequests($client);

        self::login($client, $email, self::PASSWORD, self::uniqueIp());
        self::assertResponseIsSuccessful();
    }

    /** Um ataque a partir de muitos IPs é travado, mas não nos browsers onde o dono já entrou. */
    public function testADistributedAttackIsBlockedExceptOnKnownBrowsers(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email, self::PASSWORD);
        self::assertResponseIsSuccessful();
        $known = $client->getCookieJar()->all();
        self::consume('login_email', $email, self::EMAIL_LIMIT);

        $client->getCookieJar()->clear();
        self::login($client, $email, self::PASSWORD, self::uniqueIp());
        self::assertTooManyRequests($client);

        foreach ($known as $cookie) {
            $client->getCookieJar()->set($cookie);
        }
        self::login($client, $email, self::PASSWORD, self::uniqueIp());
        self::assertResponseIsSuccessful();
    }

    /** O cookie não é um passe livre: tem o seu próprio limite, mude ou não o IP. */
    public function testAKnownBrowserHasItsOwnLimit(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        self::login($client, $email, self::PASSWORD);

        for ($i = 1; $i <= self::ATTEMPTS; ++$i) {
            self::login($client, $email, 'errada-errada-1', self::uniqueIp());
            self::assertResponseStatusCodeSame(401, "tentativa $i");
        }
        self::login($client, $email, self::PASSWORD, self::uniqueIp());
        self::assertTooManyRequests($client);
    }

    public function testAKnownBrowserIsOnlyTrustedForItsOwnAccount(): void
    {
        $client = static::createClient();
        self::login($client, $attacker = self::register($client), self::PASSWORD);
        $cookie = self::deviceCookie($client);
        self::assertTrue($cookie->isHttpOnly());
        self::assertSame('strict', $cookie->getSameSite());
        self::assertStringNotContainsString($attacker, $cookie->getName().$cookie->getValue());

        $victim = self::register($client);
        self::consume('login_email', $victim, self::EMAIL_LIMIT);
        // o cookie do atacante com o nome do da vítima
        $name = self::getContainer()->get(KnownDevice::class)->cookieName($victim);
        $client->getCookieJar()->set(new BrowserCookie($name, (string) $cookie->getValue()));

        self::login($client, $victim, self::PASSWORD, self::uniqueIp());
        self::assertTooManyRequests($client);
    }

    private static function deviceCookie(KernelBrowser $client): Cookie
    {
        foreach ($client->getResponse()->headers->getCookies() as $cookie) {
            if (str_starts_with($cookie->getName(), 'known_device_')) {
                return $cookie;
            }
        }
        self::fail('O login não marcou o browser como conhecido.');
    }

    public function testSuccessfulLoginResetsTheAttempts(): void
    {
        $client = static::createClient();
        $email = self::register($client);

        for ($round = 0; $round < 2; ++$round) {
            for ($i = 1; $i < self::ATTEMPTS; ++$i) {
                self::login($client, $email, 'errada-errada-1');
                self::assertResponseStatusCodeSame(401);
            }
            self::login($client, $email, self::PASSWORD);
            self::assertResponseIsSuccessful();
        }
    }

    public function testSuccessfulLoginDoesNotResetIpLimit(): void
    {
        $client = static::createClient();
        $email = self::register($client);
        $ip = self::uniqueIp();
        self::consume('login_ip', $ip, self::IP_LIMIT - 1);

        // o login certo não gasta o limite do IP, mas também não apaga as tentativas anteriores
        self::login($client, $email, self::PASSWORD, $ip);
        self::assertResponseIsSuccessful();
        self::login($client, self::uniqueEmail(), 'errada-errada-1', $ip);
        self::assertResponseStatusCodeSame(401);

        self::login($client, self::uniqueEmail(), 'errada-errada-1', $ip);
        self::assertTooManyRequests($client);
    }

    /** @return iterable<string, array{string, string}> */
    public static function ipLimitedEndpoints(): iterable
    {
        yield 'registo' => ['register', '/api/v1/auth/register'];
        yield 'pedido de recuperação' => ['password_reset', '/api/v1/auth/password-reset/request'];
        yield 'confirmação da recuperação' => ['password_reset', '/api/v1/auth/password-reset/confirm'];
    }

    #[DataProvider('ipLimitedEndpoints')]
    public function testEndpointIsLimitedByIp(string $limiter, string $path): void
    {
        $client = static::createClient();
        $ip = self::uniqueIp();
        self::consume($limiter, $ip.'~'.$path, self::IP_LIMIT - 1);

        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);
        $server = ['HTTP_X_CSRF_TOKEN' => $data['token'], 'REMOTE_ADDR' => $ip];

        // os pedidos inválidos também contam
        $client->jsonRequest('POST', $path, [], $server);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', $path, [], $server);
        self::assertTooManyRequests($client);

        $client->jsonRequest('POST', $path, [], ['REMOTE_ADDR' => self::uniqueIp()] + $server);
        self::assertResponseStatusCodeSame(422);
    }
}
