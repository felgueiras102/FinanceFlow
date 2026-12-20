<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\DataProvider;

/** Pedidos que alteram estado, autenticados mas sem o header X-CSRF-Token certo: 403 CSRF_INVALID. */
final class CsrfTest extends SecurityTestCase
{
    /** @return iterable<string, array{string, string, string|null, array<string, mixed>}> método, caminho (":id" = recurso da fábrica), fábrica, body */
    public static function unsafeRequests(): iterable
    {
        yield 'criar conta' => ['POST', '/api/v1/accounts', null, ['name' => 'Conta', 'type' => 'CHECKING', 'openingDate' => '2026-12-01']];
        yield 'editar conta' => ['PATCH', '/api/v1/accounts/:id', 'account', ['name' => 'X']];
        yield 'arquivar conta' => ['POST', '/api/v1/accounts/:id/archive', 'account', []];
        yield 'estornar transação' => ['POST', '/api/v1/transactions/:id/reversal', 'transaction', []];
        yield 'apagar orçamento' => ['DELETE', '/api/v1/budgets/:id', 'budget', []];
        yield 'cancelar objetivo' => ['DELETE', '/api/v1/savings-goals/:id', 'savingsGoal', []];
        yield 'confirmar importação' => ['POST', '/api/v1/imports/:id/confirm', 'importBatch', []];
        yield 'mudar o perfil' => ['PATCH', '/api/v1/me', null, ['timezone' => 'Europe/Madrid']];
        yield 'terminar sessão' => ['DELETE', '/api/v1/me/sessions/:id', 'session', []];
        yield 'exportar dados' => ['POST', '/api/v1/me/export', null, ['format' => 'json']];
        yield 'logout' => ['POST', '/api/v1/auth/logout', null, []];
    }

    /** @param array<string, mixed> $body */
    #[DataProvider('unsafeRequests')]
    public function testWithoutOrWithWrongTokenIs403(string $method, string $path, ?string $factory, array $body): void
    {
        $user = $this->verifiedUser();
        $uri = $this->uri($user, $path, $factory);

        foreach ([false, 'nope'] as $token) {
            $this->send($user, $method, $uri, $body, $token);

            self::assertResponseStatusCodeSame(403, "$method $uri com o token ".var_export($token, true));
            self::assertSame('CSRF_INVALID', self::json($this->client)['code']);
        }
    }

    /**
     * Controlo: com o token certo, o mesmo pedido passa do CSRF (o 403 de cima vem mesmo dele).
     *
     * @param array<string, mixed> $body
     */
    #[DataProvider('unsafeRequests')]
    public function testWithTheRightTokenPassesTheCsrfCheck(string $method, string $path, ?string $factory, array $body): void
    {
        $user = $this->verifiedUser();
        $uri = $this->uri($user, $path, $factory);

        $this->send($user, $method, $uri, $body);

        self::assertLessThan(400, $this->client->getResponse()->getStatusCode(), "$method $uri: ".$this->client->getResponse()->getContent());
    }

    public function testUploadWithoutTokenIs403(): void
    {
        $user = $this->verifiedUser();

        $this->upload($this->client, $user, $this->account($user)['id'], self::PT_CSV, withCsrf: false);

        self::assertResponseStatusCodeSame(403);
        self::assertSame('CSRF_INVALID', self::json($this->client)['code']);
    }

    private function uri(User $user, string $path, ?string $factory): string
    {
        if (null === $factory) {
            return $path;
        }
        /** @var array{id: string} $params */
        $params = $this->{$factory}($user);

        return str_replace(':id', $params['id'], $path);
    }
}
