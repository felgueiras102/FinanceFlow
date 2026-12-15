<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final class RateLimitTest extends WebTestCase
{
    private const PASSWORD = 'Teste-Segura-123!';
    private const EMAIL_LIMIT = 5;        // login_email em rate_limiter.yaml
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
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(201);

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

    public function testLoginAttemptAfterEmailLimitReturns429FromAnyIp(): void
    {
        $client = static::createClient();
        $email = self::register($client);

        for ($i = 1; $i <= self::EMAIL_LIMIT; ++$i) {
            self::login($client, $email, "errada-$i-xxxxx", self::uniqueIp());
            self::assertResponseStatusCodeSame(401, "tentativa $i");
        }

        // N+1.ª tentativa: bloqueada com a palavra-passe certa, outro IP e o email em maiúsculas
        self::login($client, strtoupper($email), self::PASSWORD, self::uniqueIp());
        self::assertTooManyRequests($client);
    }

    public function testSuccessfulLoginResetsEmailLimit(): void
    {
        $client = static::createClient();
        $email = self::register($client);

        for ($round = 0; $round < 2; ++$round) {
            for ($i = 1; $i < self::EMAIL_LIMIT; ++$i) {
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
