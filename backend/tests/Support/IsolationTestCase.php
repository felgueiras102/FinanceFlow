<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/**
 * Base para os testes de isolamento entre utilizadores (IDOR/BOLA).
 *
 *     $client = static::createClient();   // sempre antes de createUser()
 *     $alice = $this->createUser();
 *     // ... criar um recurso de $alice e obter o $id ...
 *     $this->assertNotVisibleToOtherUser($client, 'GET', "/api/v1/accounts/$id");
 *
 * Depois, confirma que o recurso não mudou e que $alice lhe acede com requestAs().
 */
abstract class IsolationTestCase extends WebTestCase
{
    protected function createUser(): User
    {
        $user = new User('iso-'.bin2hex(random_bytes(4)).'@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');   // estes testes entram com loginUser(), sem palavra-passe
        self::getContainer()->get(UserRepository::class)->save($user);

        return $user;
    }

    /**
     * Faz um pedido como $user, com o token CSRF nos métodos que alteram estado.
     *
     * @param array<string, mixed> $json
     */
    protected function requestAs(KernelBrowser $client, User $user, string $method, string $uri, array $json = []): void
    {
        $client->loginUser($user, 'api');
        $server = [];
        if (!\in_array($method, ['GET', 'HEAD'], true)) {
            $client->request('GET', '/api/v1/auth/csrf');
            $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
            self::assertIsArray($data);
            self::assertIsString($data['token']);
            $server['HTTP_X_CSRF_TOKEN'] = $data['token'];
        }
        $client->jsonRequest($method, $uri, $json, $server);
    }

    /**
     * Cria um segundo utilizador e garante que, para ele, o recurso responde 404.
     *
     * @param array<string, mixed> $json
     */
    protected function assertNotVisibleToOtherUser(KernelBrowser $client, string $method, string $uri, array $json = []): void
    {
        $this->requestAs($client, $this->createUser(), $method, $uri, $json);

        // Um URL errado também dá 404, mas não prova nada sobre o isolamento.
        self::assertNotNull($client->getRequest()->attributes->get('_route'), \sprintf('Não existe nenhuma rota para %s %s.', $method, $uri));
        self::assertResponseStatusCodeSame(404, \sprintf('%s %s devia ser invisível para outro utilizador.', $method, $uri));
    }
}
