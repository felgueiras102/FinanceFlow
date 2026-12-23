<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Events;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class ArchiveCategoryTest extends LedgerTestCase
{
    private static function uri(string $categoryId): string
    {
        return "/api/v1/categories/$categoryId/archive";
    }

    private static function countTransactions(string $categoryId): mixed
    {
        return self::getContainer()->get(Connection::class)->fetchOne('SELECT COUNT(*) FROM transaction WHERE category_id = ?', [$categoryId]);
    }

    private static function isArchived(string $categoryId): mixed
    {
        return self::getContainer()->get(Connection::class)->fetchOne('SELECT archived FROM category WHERE id = ?', [$categoryId]);
    }

    private function createExpenses(KernelBrowser $client, User $owner, string $categoryId, int $count): void
    {
        $account = $this->createAccount($client, $owner);
        for ($i = 0; $i < $count; ++$i) {
            $this->createExpense($client, $owner, $account, $categoryId);
        }
    }

    public function testReassignMovesAllTransactionsOfThatCategoryOnly(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createCategory($client, $alice, 'Restaurantes');
        $to = $this->createCategory($client, $alice, 'Lazer');
        $other = $this->createCategory($client, $alice, 'Saúde');
        $this->createExpenses($client, $alice, $from, 3);
        $this->createExpenses($client, $alice, $other, 1);

        $this->requestAs($client, $alice, 'POST', self::uri($from), ['reassignToCategoryId' => $to]);

        self::assertResponseStatusCodeSame(200);
        self::assertSame(['archived' => true, 'movedTransactions' => 3], self::json($client));
        self::assertSame(0, self::countTransactions($from));
        self::assertSame(3, self::countTransactions($to));
        self::assertSame(1, self::countTransactions($other));

        $this->requestAs($client, $alice, 'GET', '/api/v1/categories');
        self::assertSame(['Lazer', 'Saúde'], array_column(self::json($client), 'name'));
        $this->requestAs($client, $alice, 'GET', '/api/v1/categories?includeArchived=true');
        self::assertCount(3, self::json($client));
    }

    public function testWithoutBodyTransactionsKeepTheArchivedCategory(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Restaurantes');
        $this->createExpenses($client, $alice, $category, 2);
        $client->request('GET', '/api/v1/auth/csrf');
        $token = self::json($client)['token'];

        for ($i = 0; $i < 2; ++$i) {   // arquivar outra vez não dá erro
            $client->request('POST', self::uri($category), server: ['HTTP_X_CSRF_TOKEN' => $token]);
            self::assertResponseStatusCodeSame(200);
            self::assertSame(['archived' => true, 'movedTransactions' => 0], self::json($client));
        }

        self::assertTrue(self::isArchived($category));
        self::assertSame(2, self::countTransactions($category));
    }

    public function testNothingChangesWhenArchivingFails(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createCategory($client, $alice, 'Restaurantes');
        $to = $this->createCategory($client, $alice, 'Lazer');
        $this->createExpenses($client, $alice, $from, 2);
        $client->disableReboot();
        // falha ao gravar a categoria, depois de as transações já terem sido movidas
        self::getContainer()->get(EntityManagerInterface::class)->getEventManager()->addEventListener(Events::onFlush, new class {
            public function onFlush(OnFlushEventArgs $args): void
            {
                foreach ($args->getObjectManager()->getUnitOfWork()->getScheduledEntityUpdates() as $entity) {
                    if ($entity instanceof Category) {
                        throw new \RuntimeException('Flush failed.');
                    }
                }
            }
        });

        $this->requestAs($client, $alice, 'POST', self::uri($from), ['reassignToCategoryId' => $to]);

        self::assertProblem($client, 500, 'Flush failed.');
        self::assertSame(2, self::countTransactions($from));
        self::assertFalse(self::isArchived($from));
    }

    public function testInvalidTargetsAreRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $category = $this->createCategory($client, $alice, 'Restaurantes');
        $income = $this->createCategory($client, $alice, 'Salário', 'INCOME');
        $archived = $this->createCategory($client, $alice, 'Antiga');
        $this->requestAs($client, $alice, 'POST', self::uri($archived));
        $foreign = $this->createCategory($client, $bob, 'Lazer');

        foreach ([
            [$income, 422, 'Target category must have the same kind.'],
            [$archived, 422, 'Target category is archived.'],
            [$category, 422, 'Target category must be different from the archived one.'],
            [$foreign, 404, 'Category not found.'],
            ['', 422, 'The request contains invalid fields.'],
        ] as [$target, $status, $detail]) {
            $this->requestAs($client, $alice, 'POST', self::uri($category), ['reassignToCategoryId' => $target]);
            self::assertProblem($client, $status, $detail);
        }

        self::assertFalse(self::isArchived($category));
    }

    public function testParentWithActiveSubcategoriesReturns409(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $rent = $this->createCategory($client, $alice, 'Renda', parentId: $home);

        $this->requestAs($client, $alice, 'POST', self::uri($home));
        self::assertProblem($client, 409, 'Archive or move the subcategories first.');
        self::assertFalse(self::isArchived($home));

        $this->requestAs($client, $alice, 'POST', self::uri($rent));
        $this->requestAs($client, $alice, 'POST', self::uri($home));
        self::assertResponseStatusCodeSame(200);
    }

    public function testOtherUserCannotArchive(): void
    {
        $client = static::createClient();
        $category = $this->createCategory($client, $this->createUser(), 'Casa');

        $this->assertNotVisibleToOtherUser($client, 'POST', self::uri($category));

        self::assertFalse(self::isArchived($category));
    }

    /** Sem isto, a regra continuava a lançar transações na categoria arquivada. */
    public function testReassignAlsoMovesTheRecurrenceRules(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createCategory($client, $alice, 'Lazer');
        $to = $this->createCategory($client, $alice, 'Saúde');
        $this->requestAs($client, $alice, 'POST', '/api/v1/recurrence-rules', [
            'accountId' => $this->createAccount($client, $alice), 'categoryId' => $from, 'type' => 'EXPENSE', 'amount' => '9.99',
            'description' => 'Ginásio', 'frequency' => 'MONTHLY', 'intervalCount' => 1, 'startDate' => '2027-01-31',
        ]);
        self::assertResponseStatusCodeSame(201);

        $this->requestAs($client, $alice, 'POST', self::uri($from), ['reassignToCategoryId' => $to]);
        self::assertResponseIsSuccessful();

        $this->requestAs($client, $alice, 'GET', '/api/v1/recurrence-rules');
        self::assertSame([$to], array_column(self::json($client), 'categoryId'));
    }

    public function testArchivingIsAuditedOnce(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $from = $this->createCategory($client, $alice, 'Lazer');
        $to = $this->createCategory($client, $alice, 'Saúde');
        $this->createExpenses($client, $alice, $from, 2);

        $this->requestAs($client, $alice, 'POST', self::uri($from), ['reassignToCategoryId' => $to]);
        $this->requestAs($client, $alice, 'POST', self::uri($from));   // já arquivada: nada muda
        self::assertResponseIsSuccessful();

        $changes = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            "SELECT changes FROM audit_event WHERE action = 'category.archived' AND resource_id = ?", [$from]);
        self::assertCount(1, $changes);
        self::assertIsString($changes[0]);
        self::assertEquals(['reassignedTo' => $to, 'movedTransactions' => 2], json_decode($changes[0], true));
    }

    public function testUnarchive(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $parent = $this->createCategory($client, $alice, 'Casa');
        $child = $this->createCategory($client, $alice, 'Renda', parentId: $parent);
        $this->requestAs($client, $alice, 'POST', self::uri($child));
        $this->requestAs($client, $alice, 'POST', self::uri($parent));

        // a subcategoria não pode voltar enquanto a mãe estiver arquivada
        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$child/unarchive");
        self::assertProblem($client, 422, 'Parent is archived.');

        foreach ([$parent, $child, $child] as $id) {   // a última repete: é idempotente
            $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$id/unarchive");
            self::assertResponseIsSuccessful();
            self::assertFalse(self::json($client)['archived']);
        }
    }

    public function testUnarchiveIsRefusedWhenTheNameWasTakenMeanwhile(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $old = $this->createCategory($client, $alice, 'Ginásio');
        $this->requestAs($client, $alice, 'POST', self::uri($old));
        $this->createCategory($client, $alice, 'ginasio');

        $this->requestAs($client, $alice, 'POST', "/api/v1/categories/$old/unarchive");
        self::assertProblem($client, 409, 'A category with this name already exists here.');
        self::assertTrue(self::isArchived($old));
    }
}
