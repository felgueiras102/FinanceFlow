<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Tests\Support\IsolationTestCase;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Uid\Uuid;

final class CategoryControllerTest extends IsolationTestCase
{
    private const URI = '/api/v1/categories';

    /** @return array<mixed> */
    private static function json(KernelBrowser $client): array
    {
        $data = json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    private function createCategory(KernelBrowser $client, User $owner, string $name, ?string $parentId = null, string $kind = 'EXPENSE'): string
    {
        $this->requestAs($client, $owner, 'POST', self::URI, ['name' => $name, 'kind' => $kind, 'parentId' => $parentId]);
        self::assertResponseStatusCodeSame(201);
        $id = self::json($client)['id'];
        self::assertIsString($id);

        return $id;
    }

    private static function assertProblem422(KernelBrowser $client, string $detail): void
    {
        self::assertResponseStatusCodeSame(422);
        self::assertSame($detail, self::json($client)['detail']);
    }

    public function testNewUserGetsTheDefaultCategories(): void
    {
        $client = static::createClient();
        $email = 'seed-'.bin2hex(random_bytes(4)).'@example.test';
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => 'Teste-Segura-123!']);
        self::assertResponseStatusCodeSame(201);
        $user = self::getContainer()->get(UserRepository::class)->findOneByEmail($email);
        self::assertNotNull($user);

        $paths = [];
        foreach (self::getContainer()->get(CategoryRepository::class)->listFor($user, true) as $category) {
            $paths[] = implode(' > ', array_filter([$category->getKind()->value, $category->getParent()?->getName(), $category->getName()]));
        }

        self::assertEqualsCanonicalizing([
            'EXPENSE > Casa',
            'EXPENSE > Casa > Renda',
            'EXPENSE > Casa > Eletricidade',
            'EXPENSE > Casa > Água',
            'EXPENSE > Casa > Internet',
            'EXPENSE > Alimentação',
            'EXPENSE > Alimentação > Supermercado',
            'EXPENSE > Alimentação > Restaurantes',
            'EXPENSE > Transportes',
            'EXPENSE > Transportes > Combustível',
            'EXPENSE > Transportes > Transportes públicos',
            'EXPENSE > Saúde',
            'EXPENSE > Lazer',
            'INCOME > Salário',
            'INCOME > Outros rendimentos',
        ], $paths);
    }

    public function testCreateShowAndList(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $rent = $this->createCategory($client, $alice, 'Renda', $home);
        $expected = ['id' => $rent, 'name' => 'Renda', 'kind' => 'EXPENSE', 'parentId' => $home, 'archived' => false];

        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$rent);
        self::assertResponseIsSuccessful();
        self::assertSame($expected, self::json($client));

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertSame([
            ['id' => $home, 'name' => 'Casa', 'kind' => 'EXPENSE', 'parentId' => null, 'archived' => false],
            $expected,
        ], self::json($client));
    }

    public function testArchivedCategoriesAreListedOnlyOnRequest(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createCategory($client, $alice, 'Casa');
        $category = self::getContainer()->get(CategoryRepository::class)->findOwned(Uuid::fromString($id), $alice);
        self::assertNotNull($category);
        $category->archive();
        self::getContainer()->get(EntityManagerInterface::class)->flush();

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertSame([], self::json($client));
        $this->requestAs($client, $alice, 'GET', self::URI.'?includeArchived=true');
        self::assertCount(1, self::json($client));
    }

    public function testDuplicateNameInTheSamePlaceIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $this->createCategory($client, $alice, 'Lazer');
        $this->createCategory($client, $alice, 'Renda', $home);

        // case, accents and spacing do not make another name
        foreach ([['name' => ' LAZER ', 'kind' => 'EXPENSE', 'parentId' => null], ['name' => 'renda', 'kind' => 'EXPENSE', 'parentId' => $home]] as $payload) {
            $this->requestAs($client, $alice, 'POST', self::URI, $payload);
            self::assertResponseStatusCodeSame(409);
            self::assertSame('CATEGORY_NAME_TAKEN', self::json($client)['code']);
        }
    }

    public function testSameNameElsewhereIsAllowed(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $this->createCategory($client, $alice, 'Outros', $home);

        $this->createCategory($client, $alice, 'Outros');                                // top level
        $this->createCategory($client, $alice, 'Outros', $this->createCategory($client, $alice, 'Lazer')); // another parent
        $this->createCategory($client, $alice, 'Outros', null, 'INCOME');                // another kind
        $this->createCategory($client, $this->createUser(), 'Casa');                     // another user
        self::assertSame(201, $client->getResponse()->getStatusCode());
    }

    public function testArchivedCategoryFreesItsName(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $leisure = $this->createCategory($client, $alice, 'Lazer');
        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$leisure.'/archive');
        self::assertResponseIsSuccessful();

        $this->createCategory($client, $alice, 'Lazer');
        self::assertSame(201, $client->getResponse()->getStatusCode());
    }

    public function testRenameOrMoveOntoATakenNameIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $this->createCategory($client, $alice, 'Renda', $home);
        $leisure = $this->createCategory($client, $alice, 'Lazer');
        $rent = $this->createCategory($client, $alice, 'Renda');

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$leisure, ['name' => 'casa']);
        self::assertResponseStatusCodeSame(409);
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$rent, ['parentId' => $home]);
        self::assertResponseStatusCodeSame(409);

        // keeping its own name is not a conflict
        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$leisure, ['name' => 'Lazer']);
        self::assertResponseIsSuccessful();
    }

    public function testThirdLevelIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $rent = $this->createCategory($client, $alice, 'Renda', $this->createCategory($client, $alice, 'Casa'));

        $this->requestAs($client, $alice, 'POST', self::URI, ['name' => 'Renda Lisboa', 'kind' => 'EXPENSE', 'parentId' => $rent]);

        self::assertProblem422($client, 'Maximum depth is 2.');
    }

    public function testMovingACategoryWithChildrenIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $this->createCategory($client, $alice, 'Renda', $home);
        $leisure = $this->createCategory($client, $alice, 'Lazer');

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$home, ['name' => 'Lar', 'parentId' => $leisure]);
        self::assertProblem422($client, 'A category with subcategories cannot become a subcategory.');

        // o pedido falhou por inteiro: o nome também não mudou
        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$home);
        self::assertSame('Casa', self::json($client)['name']);
    }

    public function testIncompatibleKindIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');

        $this->requestAs($client, $alice, 'POST', self::URI, ['name' => 'Prémios', 'kind' => 'INCOME', 'parentId' => $home]);

        self::assertProblem422($client, 'Parent must have the same kind.');
    }

    public function testUpdateDistinguishesAbsentParentFromNull(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $rent = $this->createCategory($client, $alice, 'Renda', $home);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$rent, ['name' => 'Aluguer']);
        self::assertResponseIsSuccessful();
        self::assertSame('Aluguer', self::json($client)['name']);
        self::assertSame($home, self::json($client)['parentId']);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$rent, ['parentId' => null]);
        self::assertResponseIsSuccessful();
        self::assertSame('Aluguer', self::json($client)['name']);
        self::assertNull(self::json($client)['parentId']);

        $this->requestAs($client, $alice, 'PATCH', self::URI.'/'.$rent, ['parentId' => $home]);
        self::assertResponseIsSuccessful();
        self::assertSame($home, self::json($client)['parentId']);
    }

    /** @param array<string, mixed> $overrides */
    #[DataProvider('invalidPayloads')]
    public function testInvalidPayloadReturns422(array $overrides): void
    {
        $client = static::createClient();
        $this->requestAs($client, $this->createUser(), 'POST', self::URI, ['name' => 'Casa', 'kind' => 'EXPENSE', ...$overrides]);

        self::assertResponseStatusCodeSame(422);
        self::assertArrayHasKey('errors', self::json($client));
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function invalidPayloads(): iterable
    {
        yield 'blank name' => [['name' => '   ']];
        yield 'name too long' => [['name' => str_repeat('a', 101)]];
        yield 'unknown kind' => [['kind' => 'TRANSFER']];
        yield 'malformed parent' => [['parentId' => 'abc']];
        yield 'empty parent' => [['parentId' => '']];
    }

    public function testOtherUserCannotSeeChangeOrUseTheCategory(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $bob = $this->createUser();
        $home = $this->createCategory($client, $alice, 'Casa');
        $uri = self::URI.'/'.$home;

        $this->assertNotVisibleToOtherUser($client, 'GET', $uri);
        $this->assertNotVisibleToOtherUser($client, 'PATCH', $uri, ['name' => 'Roubada']);
        $this->assertNotVisibleToOtherUser($client, 'POST', self::URI, ['name' => 'Renda', 'kind' => 'EXPENSE', 'parentId' => $home]);

        $bobCategory = $this->createCategory($client, $bob, 'Do Bob');
        $this->requestAs($client, $bob, 'PATCH', self::URI.'/'.$bobCategory, ['parentId' => $home]);
        self::assertResponseStatusCodeSame(404);

        $this->requestAs($client, $alice, 'GET', self::URI);
        self::assertSame([['id' => $home, 'name' => 'Casa', 'kind' => 'EXPENSE', 'parentId' => null, 'archived' => false]], self::json($client));
    }
}
