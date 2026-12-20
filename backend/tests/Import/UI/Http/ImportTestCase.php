<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\HttpFoundation\File\UploadedFile;

/** Uploads, maps and confirms CSV imports through the API. */
abstract class ImportTestCase extends LedgerTestCase
{
    /** Portuguese statement: 2 valid rows, 1 invalid date and 1 invalid amount. */
    protected const string PT_CSV = "Data;Descrição;Valor\r\n"
        ."01/12/2026;Supermercado Continente;-45,20\r\n"
        ."02/12/2026;Salário;1.850,00\r\n"
        ."32/12/2026;Data inválida;-10,00\r\n"
        ."03/12/2026;Valor inválido;abc\r\n";

    /** @var array<string, int|string|bool> */
    protected const array PT_MAPPING = ['dateColumn' => 0, 'descriptionColumn' => 1, 'amountColumn' => 2, 'dateFormat' => 'd/m/Y', 'decimalSeparator' => ',', 'hasHeader' => true];

    protected function createVerifiedUser(): User
    {
        $user = $this->createUser();
        $user->markEmailVerified(new \DateTimeImmutable());
        self::getContainer()->get(UserRepository::class)->save($user);

        return $user;
    }

    protected function csrfToken(KernelBrowser $client, User $user): string
    {
        $client->loginUser($user, 'api');
        $client->request('GET', '/api/v1/auth/csrf');
        $token = self::json($client)['token'];
        self::assertIsString($token);

        return $token;
    }

    /** POST /imports/csv with $content as the file. */
    protected function upload(KernelBrowser $client, User $user, string $accountId, string $content, string $filename = 'extrato.csv', bool $withCsrf = true): void
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'csv');
        file_put_contents($path, $content);
        $server = $withCsrf ? ['HTTP_X_CSRF_TOKEN' => $this->csrfToken($client, $user)] : [];
        $client->loginUser($user, 'api');
        $client->request('POST', '/api/v1/imports/csv', ['accountId' => $accountId],
            ['file' => new UploadedFile($path, $filename, 'text/csv', null, true)], $server);
    }

    /** @return string the batch id */
    protected function uploadOk(KernelBrowser $client, User $user, string $accountId, string $content = self::PT_CSV): string
    {
        $this->upload($client, $user, $accountId, $content);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    /**
     * @param array<string, int|string|bool|null> $overrides
     *
     * @return array<mixed> the response of PUT /mapping
     */
    protected function map(KernelBrowser $client, User $user, string $batchId, array $overrides = []): array
    {
        $this->requestAs($client, $user, 'PUT', "/api/v1/imports/$batchId/mapping", [...self::PT_MAPPING, ...$overrides]);

        return self::json($client);
    }

    /** @return string the batch id, VALIDATED */
    protected function uploadAndMap(KernelBrowser $client, User $user, string $accountId, string $content = self::PT_CSV): string
    {
        $id = $this->uploadOk($client, $user, $accountId, $content);
        $this->map($client, $user, $id);
        self::assertResponseIsSuccessful();

        return $id;
    }

    /** @return array<mixed> GET /imports/{id} */
    protected function show(KernelBrowser $client, User $user, string $batchId, string $query = ''): array
    {
        $this->requestAs($client, $user, 'GET', "/api/v1/imports/$batchId".('' === $query ? '' : '?'.$query));
        self::assertResponseIsSuccessful();

        return self::json($client);
    }

    /** @return list<array<string, mixed>> the rows of the first page */
    protected function rows(KernelBrowser $client, User $user, string $batchId, string $query = 'limit=100'): array
    {
        $rows = $this->show($client, $user, $batchId, $query)['rows'];
        self::assertIsArray($rows);
        self::assertIsArray($rows['items']);

        /** @var list<array<string, mixed>> $items */
        $items = $rows['items'];

        return $items;
    }

    /** @return array<string, mixed> the first row with this description */
    protected function rowWith(KernelBrowser $client, User $user, string $batchId, string $description): array
    {
        foreach ($this->rows($client, $user, $batchId) as $row) {
            if ($row['description'] === $description) {
                return $row;
            }
        }
        self::fail("No row \"$description\".");
    }

    /** @return array<mixed> */
    protected function confirm(KernelBrowser $client, User $user, string $batchId): array
    {
        $this->requestAs($client, $user, 'POST', "/api/v1/imports/$batchId/confirm");

        return self::json($client);
    }
}
