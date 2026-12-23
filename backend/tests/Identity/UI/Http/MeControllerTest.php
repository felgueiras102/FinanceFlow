<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Application\HasFinancialDataQuery;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class MeControllerTest extends WebTestCase
{
    private static function loggedInClient(): KernelBrowser
    {
        $client = static::createClient();
        $client->disableReboot();
        $user = new User('me-'.bin2hex(random_bytes(4)).'@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');
        self::getContainer()->get(UserRepository::class)->save($user);
        $client->loginUser($user, 'api');

        return $client;
    }

    /** @param array<string, string> $payload */
    private static function patch(KernelBrowser $client, array $payload): void
    {
        $client->request('GET', '/api/v1/auth/csrf');
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);
        self::assertIsString($data['token']);
        $client->jsonRequest('PATCH', '/api/v1/me', $payload, ['HTTP_X_CSRF_TOKEN' => $data['token']]);
    }

    public function testShowDoesNotExposeInternals(): void
    {
        $client = self::loggedInClient();
        $client->request('GET', '/api/v1/me');

        self::assertResponseIsSuccessful();
        $content = (string) $client->getResponse()->getContent();
        self::assertStringContainsString('"baseCurrency":"EUR"', $content);
        self::assertStringNotContainsString('password', $content);
        self::assertStringNotContainsString('status', $content);
    }

    public function testUpdatesPreferences(): void
    {
        $client = self::loggedInClient();
        self::patch($client, ['timezone' => 'America/Sao_Paulo', 'locale' => 'pt-BR', 'baseCurrency' => 'BRL']);

        self::assertResponseIsSuccessful();
        self::assertStringContainsString('"timezone":"America\/Sao_Paulo"', (string) $client->getResponse()->getContent());
    }

    public function testNameIsOptionalAndCanBeCleared(): void
    {
        $client = self::loggedInClient();
        $client->request('GET', '/api/v1/me');
        self::assertStringContainsString('"name":null', (string) $client->getResponse()->getContent());

        self::patch($client, ['name' => ' Ana  Silva ']);
        self::assertResponseIsSuccessful();
        self::assertStringContainsString('"name":"Ana Silva"', (string) $client->getResponse()->getContent());

        // sem "name" o nome fica; "" apaga-o
        self::patch($client, ['timezone' => 'Europe/Madrid']);
        self::assertStringContainsString('"name":"Ana Silva"', (string) $client->getResponse()->getContent());
        self::patch($client, ['name' => '']);
        self::assertStringContainsString('"name":null', (string) $client->getResponse()->getContent());

        self::patch($client, ['name' => str_repeat('a', 101)]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testInvalidValuesReturn422(): void
    {
        $client = self::loggedInClient();
        self::patch($client, ['timezone' => 'Marte/Base', 'baseCurrency' => 'XYZ']);

        self::assertResponseStatusCodeSame(422);
        $content = (string) $client->getResponse()->getContent();
        self::assertStringContainsString('"timezone"', $content);
        self::assertStringContainsString('"baseCurrency"', $content);
    }

    public function testBaseCurrencyIsLockedWhenUserHasFinancialData(): void
    {
        $client = self::loggedInClient();
        self::getContainer()->set(HasFinancialDataQuery::class, new class implements HasFinancialDataQuery {
            public function forUser(User $user): bool
            {
                return true;
            }
        });

        self::patch($client, ['baseCurrency' => 'USD']);
        self::assertResponseStatusCodeSame(422);

        // a página de Definições sabe-o antes de tentar
        $client->request('GET', '/api/v1/me');
        self::assertStringContainsString('"canChangeBaseCurrency":false', (string) $client->getResponse()->getContent());

        // e mudar só o idioma continua a funcionar
        self::patch($client, ['locale' => 'en-GB']);
        self::assertResponseIsSuccessful();
        $content = (string) $client->getResponse()->getContent();
        self::assertStringContainsString('"locale":"en-GB"', $content);
        self::assertStringContainsString('"canChangeBaseCurrency":false', $content);
    }

    public function testBaseCurrencyCanChangeWithoutFinancialData(): void
    {
        $client = self::loggedInClient();
        $client->request('GET', '/api/v1/me');

        self::assertResponseIsSuccessful();
        self::assertStringContainsString('"canChangeBaseCurrency":true', (string) $client->getResponse()->getContent());
    }

    /** Um "" passava na validação e deixava o utilizador com um fuso que parte tudo o que calcula "hoje". */
    public function testEmptyOrTooLongPreferencesReturn422(): void
    {
        $client = self::loggedInClient();

        foreach ([['timezone' => ''], ['locale' => ''], ['baseCurrency' => ''], ['locale' => 'pt_PT.UTF-8']] as $payload) {
            self::patch($client, $payload);

            self::assertResponseStatusCodeSame(422, (string) json_encode($payload));
            self::assertStringContainsString('"'.array_key_first($payload).'"', (string) $client->getResponse()->getContent());
        }
    }
}
