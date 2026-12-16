<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Tests\Support\IsolationTestCase;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** Cria contas, categorias e transações através da API. */
abstract class LedgerTestCase extends IsolationTestCase
{
    /** @return array<mixed> */
    protected static function json(KernelBrowser $client): array
    {
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    protected static function assertProblem(KernelBrowser $client, int $status, string $detail): void
    {
        self::assertResponseStatusCodeSame($status);
        self::assertSame($detail, self::json($client)['detail']);
    }

    /** @param array<string, mixed> $payload */
    private function create(KernelBrowser $client, User $owner, string $uri, array $payload): string
    {
        $this->requestAs($client, $owner, 'POST', $uri, $payload);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    protected function createAccount(KernelBrowser $client, User $owner): string
    {
        return $this->create($client, $owner, '/api/v1/accounts', ['name' => 'Conta', 'type' => 'CHECKING', 'openingDate' => '2026-01-01']);
    }

    protected function createCategory(KernelBrowser $client, User $owner, string $name, string $kind = 'EXPENSE', ?string $parentId = null): string
    {
        return $this->create($client, $owner, '/api/v1/categories', ['name' => $name, 'kind' => $kind, 'parentId' => $parentId]);
    }

    /** @param array<string, string> $overrides */
    protected function createExpense(KernelBrowser $client, User $owner, string $accountId, string $categoryId, array $overrides = []): string
    {
        return $this->create($client, $owner, '/api/v1/transactions', [
            'type' => 'EXPENSE', 'accountId' => $accountId, 'categoryId' => $categoryId, 'amount' => '12.50', 'date' => '2026-03-01',
            ...$overrides,
        ]);
    }
}
