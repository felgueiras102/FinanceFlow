<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Identity\Domain\UserSession;
use App\Tests\Import\UI\Http\ImportTestCase;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/**
 * Base dos testes de segurança (#66). Cada fábrica cria um recurso do $owner pela API e devolve os
 * parâmetros da rota que o identificam (['id' => ...] ou ['id' => ..., 'rowId' => ...]).
 */
abstract class SecurityTestCase extends ImportTestCase
{
    protected KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = static::createClient();
    }

    /** Com o email confirmado: a importação exige-o, e assim nenhum 403 se confunde com o isolamento. */
    protected function verifiedUser(): User
    {
        $user = $this->createUser();
        $user->markEmailVerified(new \DateTimeImmutable());
        self::getContainer()->get(UserRepository::class)->save($user);

        return $user;
    }

    /**
     * Pedido JSON autenticado. Sem $csrf, não envia o header; com uma string, envia esse valor.
     *
     * @param array<string, mixed> $body
     */
    protected function send(User $user, string $method, string $uri, array $body = [], bool|string $csrf = true): void
    {
        if (true === $csrf) {
            $this->requestAs($this->client, $user, $method, $uri, $body);

            return;
        }
        $this->client->loginUser($user, 'api');
        $this->client->jsonRequest($method, $uri, $body, false === $csrf ? [] : ['HTTP_X_CSRF_TOKEN' => $csrf]);
    }

    protected static function em(): EntityManagerInterface
    {
        return self::getContainer()->get(EntityManagerInterface::class);
    }

    /** @return array{id: string} */
    protected function account(User $owner): array
    {
        return ['id' => $this->createAccount($this->client, $owner, ['openingBalance' => '100.00'])];
    }

    /** @return array{id: string} */
    protected function category(User $owner): array
    {
        return ['id' => $this->createCategory($this->client, $owner, 'Casa')];
    }

    /** @return array{id: string} */
    protected function transaction(User $owner): array
    {
        return ['id' => $this->createExpense($this->client, $owner, $this->account($owner)['id'], $this->category($owner)['id'])];
    }

    /** @return array{id: string} */
    protected function transfer(User $owner): array
    {
        return ['id' => $this->createTransfer($this->client, $owner, $this->account($owner)['id'], $this->account($owner)['id'], ['amount' => '10.00'])];
    }

    /** @return array{id: string} */
    protected function budget(User $owner): array
    {
        return ['id' => $this->created($owner, '/api/v1/budgets', ['categoryId' => $this->category($owner)['id'], 'month' => '2026-12', 'limit' => '100.00'])];
    }

    /** @return array{id: string} */
    protected function recurrenceRule(User $owner): array
    {
        return ['id' => $this->created($owner, '/api/v1/recurrence-rules', [
            'type' => 'EXPENSE', 'accountId' => $this->account($owner)['id'], 'categoryId' => $this->category($owner)['id'],
            'amount' => '650.00', 'description' => 'Renda', 'frequency' => 'MONTHLY', 'startDate' => '2030-01-01', 'dayOfMonth' => 1,
        ])];
    }

    /** @return array{id: string} */
    protected function savingsGoal(User $owner): array
    {
        return ['id' => $this->created($owner, '/api/v1/savings-goals', ['name' => 'Férias', 'targetAmount' => '1000.00'])];
    }

    /** @return array{id: string} */
    protected function session(User $owner): array
    {
        $session = new UserSession($owner, 'sec-'.bin2hex(random_bytes(8)), null);
        self::em()->persist($session);
        self::em()->flush();

        return ['id' => $session->getId()->toRfc4122()];
    }

    /**
     * Um lote já mapeado (VALIDATED), para todas as rotas o aceitarem do dono.
     *
     * @return array{id: string}
     */
    protected function importBatch(User $owner): array
    {
        return ['id' => $this->uploadAndMap($this->client, $owner, $this->account($owner)['id'])];
    }

    /** @return array{id: string, rowId: string} */
    protected function importRow(User $owner): array
    {
        $batch = $this->importBatch($owner);
        $row = $this->rowWith($this->client, $owner, $batch['id'], 'Supermercado Continente');
        self::assertIsString($row['id']);

        return ['id' => $batch['id'], 'rowId' => $row['id']];
    }

    /** @param array<string, mixed> $payload */
    protected function created(User $owner, string $uri, array $payload): string
    {
        $this->requestAs($this->client, $owner, 'POST', $uri, $payload);
        self::assertResponseStatusCodeSame(201, (string) $this->client->getResponse()->getContent());
        $id = self::json($this->client)['id'];
        self::assertIsString($id);

        return $id;
    }
}
