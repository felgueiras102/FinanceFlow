<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

use App\Identity\Domain\User;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class CategorySuggestionTest extends ImportTestCase
{
    private const string CSV = "Data;Descrição;Valor\r\n"
        ."05/12/2026;COMPRA 4821 PINGO DOCE LISBOA;-23,10\r\n"
        ."06/12/2026;CONTINENTE MODELO;20,00\r\n"
        ."07/12/2026;Loja nova;-5,00\r\n";

    /** @return array<mixed> */
    private function setCategory(KernelBrowser $client, User $user, string $batchId, string $rowId, ?string $categoryId): array
    {
        $this->requestAs($client, $user, 'PUT', "/api/v1/imports/$batchId/rows/$rowId/category", ['categoryId' => $categoryId]);

        return self::json($client);
    }

    public function testSuggestsTheLatestChoiceForTheMerchant(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);
        $casa = $this->createCategory($client, $user, 'Casa');
        $supermercado = $this->createCategory($client, $user, 'Supermercado');
        $this->createExpense($client, $user, $accountId, $casa, ['description' => 'Pingo Doce', 'date' => '2026-01-10']);
        $this->createExpense($client, $user, $accountId, $supermercado, ['description' => 'Pingo Doce · compras da semana', 'date' => '2026-02-10']);
        $this->createExpense($client, $user, $accountId, $supermercado, ['description' => 'Continente', 'date' => '2026-02-11']);

        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);

        $rows = $this->rows($client, $user, $id);
        self::assertSame([$supermercado, null, null], array_column($rows, 'categoryId'));
        self::assertSame([true, false, false], array_column($rows, 'categorySuggested'), 'a refund does not get an expense category');
        $summary = $this->show($client, $user, $id)['summary'];
        self::assertIsArray($summary);
        self::assertSame(2, $summary['uncategorized']);
    }

    public function testArchivedCategoryInTheHistoryIsNotSuggested(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);
        $casa = $this->createCategory($client, $user, 'Casa');
        $archived = $this->createCategory($client, $user, 'Supermercado');
        $this->createExpense($client, $user, $accountId, $casa, ['description' => 'Pingo Doce', 'date' => '2026-01-10']);
        $this->createExpense($client, $user, $accountId, $archived, ['description' => 'Pingo Doce', 'date' => '2026-02-10']);
        $this->requestAs($client, $user, 'POST', "/api/v1/categories/$archived/archive");
        self::assertResponseIsSuccessful();

        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);

        // the latest choice is archived: the older choice that is still active is suggested
        self::assertSame($casa, $this->rows($client, $user, $id)[0]['categoryId']);
    }

    public function testAnotherUsersHistoryIsIgnored(): void
    {
        $client = static::createClient();
        $other = $this->createVerifiedUser();
        $otherAccount = $this->createAccount($client, $other);
        $this->createExpense($client, $other, $otherAccount, $this->createCategory($client, $other, 'Supermercado'), ['description' => 'Pingo Doce']);
        $user = $this->createVerifiedUser();

        $id = $this->uploadAndMap($client, $user, $this->createAccount($client, $user), self::CSV);

        self::assertSame([null, null, null], array_column($this->rows($client, $user, $id), 'categoryId'));
    }

    public function testChangeAndClearTheCategory(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);
        $expense = $this->createCategory($client, $user, 'Supermercado');
        $income = $this->createCategory($client, $user, 'Reembolsos', 'INCOME');
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        [$purchase, $refund] = $this->rows($client, $user, $id);
        self::assertIsString($purchase['id']);
        self::assertIsString($refund['id']);

        $row = $this->setCategory($client, $user, $id, $purchase['id'], $expense);
        self::assertResponseIsSuccessful();
        self::assertSame([$expense, false], [$row['categoryId'], $row['categorySuggested']]);

        $this->setCategory($client, $user, $id, $refund['id'], $expense);
        self::assertProblem($client, 422, 'Category kind does not match the amount.');
        self::assertSame($income, $this->setCategory($client, $user, $id, $refund['id'], $income)['categoryId']);

        $row = $this->setCategory($client, $user, $id, $purchase['id'], null);
        self::assertSame([null, false], [$row['categoryId'], $row['categorySuggested']]);

        $this->setCategory($client, $user, $id, $purchase['id'], 'not-a-uuid');
        self::assertResponseStatusCodeSame(422);
    }

    public function testAnotherUsersCategoryIsNotFound(): void
    {
        $client = static::createClient();
        $other = $this->createVerifiedUser();
        $foreign = $this->createCategory($client, $other, 'Supermercado');
        $user = $this->createVerifiedUser();
        $id = $this->uploadAndMap($client, $user, $this->createAccount($client, $user), self::CSV);
        $rowId = $this->rows($client, $user, $id)[0]['id'];
        self::assertIsString($rowId);

        $this->setCategory($client, $user, $id, $rowId, $foreign);

        self::assertProblem($client, 404, 'Category not found.');
        $this->assertNotVisibleToOtherUser($client, 'PUT', "/api/v1/imports/$id/rows/$rowId/category", ['categoryId' => null]);
    }

    public function testArchivedCategoryIsRejectedAndDroppedOnConfirm(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);
        $kept = $this->createCategory($client, $user, 'Supermercado');
        $archived = $this->createCategory($client, $user, 'Lojas');
        $id = $this->uploadAndMap($client, $user, $accountId, self::CSV);
        [$purchase, , $shop] = $this->rows($client, $user, $id);
        self::assertIsString($purchase['id']);
        self::assertIsString($shop['id']);
        $this->setCategory($client, $user, $id, $purchase['id'], $kept);
        $this->setCategory($client, $user, $id, $shop['id'], $archived);
        self::assertResponseIsSuccessful();

        $this->requestAs($client, $user, 'POST', "/api/v1/categories/$archived/archive");
        self::assertResponseIsSuccessful();
        $this->setCategory($client, $user, $id, $shop['id'], $archived);
        self::assertProblem($client, 422, 'Category is archived.');

        // archived between the review and the confirmation: the row is imported without a category
        $this->confirm($client, $user, $id);
        self::assertResponseIsSuccessful();
        $this->requestAs($client, $user, 'GET', "/api/v1/transactions?accountId=$accountId");
        $categories = array_column((array) self::json($client)['items'], 'categoryId', 'description');
        self::assertSame($kept, $categories['COMPRA 4821 PINGO DOCE LISBOA']);
        self::assertNull($categories['Loja nova']);
        self::assertNull($categories['CONTINENTE MODELO']);

        $this->setCategory($client, $user, $id, $purchase['id'], null);
        self::assertProblem($client, 409, 'Rows can only change while the import is being reviewed.');
    }

    public function testEmptyCategoryIdReturns422(): void
    {
        $client = static::createClient();
        $id = '01900000-0000-7000-8000-000000000000';
        $this->requestAs($client, $this->createUser(), 'PUT', "/api/v1/imports/$id/rows/$id/category", ['categoryId' => '']);

        self::assertResponseStatusCodeSame(422);
    }
}
