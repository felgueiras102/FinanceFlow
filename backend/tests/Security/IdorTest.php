<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Tests\Import\UI\Http\ImportTestCase;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * IDOR/BOLA: o utilizador B pede um recurso do utilizador A, por todas as rotas com {id}, e recebe
 * 404 (#20). O RouteCoverageTest falha se aparecer uma rota com {id} que não esteja aqui.
 *
 * Cada body é válido: o #[MapRequestPayload] valida antes de o controller correr, e um body
 * inválido daria 422 sem chegar à verificação do dono.
 */
final class IdorTest extends SecurityTestCase
{
    /** Substituído por uma conta do próprio B: só o recurso do caminho é de outro utilizador. */
    private const string OWN_ACCOUNT = '@ownAccount';

    /** @var array<string, array{string, string, array<string, mixed>|null}> nome da rota => [método, fábrica do recurso de A, body válido] */
    public const array ROUTES = [
        'account_show' => ['GET', 'account', null],
        'account_update' => ['PATCH', 'account', ['name' => 'X']],
        'account_archive' => ['POST', 'account', null],
        'account_unarchive' => ['POST', 'account', null],
        'category_show' => ['GET', 'category', null],
        'category_update' => ['PATCH', 'category', ['name' => 'X']],
        'category_archive' => ['POST', 'category', null],
        'category_unarchive' => ['POST', 'category', null],
        'transaction_show' => ['GET', 'transaction', null],
        'transaction_update' => ['PATCH', 'transaction', ['description' => 'X']],
        'transaction_reverse' => ['POST', 'transaction', null],
        'transfer_show' => ['GET', 'transfer', null],
        'transfer_update' => ['PATCH', 'transfer', ['description' => 'X']],
        'transfer_reverse' => ['POST', 'transfer', null],
        'budget_show' => ['GET', 'budget', null],
        'budget_update' => ['PATCH', 'budget', ['limit' => '10.00']],
        'budget_delete' => ['DELETE', 'budget', null],
        'recurrence_rule_show' => ['GET', 'recurrenceRule', null],
        'recurrence_rule_update' => ['PATCH', 'recurrenceRule', ['description' => 'X']],
        'recurrence_rule_pause' => ['POST', 'recurrenceRule', null],
        'recurrence_rule_resume' => ['POST', 'recurrenceRule', null],
        'savings_goal_show' => ['GET', 'savingsGoal', null],
        'savings_goal_update' => ['PATCH', 'savingsGoal', ['name' => 'X']],
        'savings_goal_cancel' => ['DELETE', 'savingsGoal', null],
        'savings_goal_contribute' => ['POST', 'savingsGoal', ['accountId' => self::OWN_ACCOUNT, 'amount' => '1.00', 'date' => '2026-12-01']],
        'me_sessions_delete' => ['DELETE', 'session', null],
        'import_show' => ['GET', 'importBatch', null],
        'import_map' => ['PUT', 'importBatch', ImportTestCase::PT_MAPPING],
        'import_row_action' => ['PATCH', 'importRow', ['action' => 'skip']],
        'import_row_category' => ['PUT', 'importRow', ['categoryId' => null]],
        'import_confirm' => ['POST', 'importBatch', null],
        'import_discard' => ['DELETE', 'importBatch', null],
    ];

    /** @return iterable<string, array{string}> */
    public static function routes(): iterable
    {
        foreach (array_keys(self::ROUTES) as $name) {
            yield $name => [$name];
        }
    }

    #[DataProvider('routes')]
    public function testOtherUserGets404(string $route): void
    {
        [$method, $factory, $body] = self::ROUTES[$route];
        $alice = $this->verifiedUser();
        /** @var array<string, string> $params */
        $params = $this->{$factory}($alice);
        $bob = $this->verifiedUser();
        if (null !== $body && self::OWN_ACCOUNT === ($body['accountId'] ?? null)) {
            $body['accountId'] = $this->account($bob)['id'];
        }
        $uri = self::getContainer()->get('router')->generate($route, $params);

        $this->send($bob, $method, $uri, $body ?? []);

        self::assertSame($route, $this->client->getRequest()->attributes->get('_route'), "$method $uri não chegou à rota $route.");
        self::assertResponseStatusCodeSame(404, "$method $uri devolveu outro código ao utilizador B: ".$this->client->getResponse()->getContent());

        // controlo: o dono chega ao mesmo recurso (prova que o 404 não vem de um id ou body errados)
        $this->send($alice, 'GET', $uri);
        self::assertNotSame(404, $this->client->getResponse()->getStatusCode(), "O dono não encontra $uri.");
    }
}
