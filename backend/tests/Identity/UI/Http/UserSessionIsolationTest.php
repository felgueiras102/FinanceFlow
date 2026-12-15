<?php

declare(strict_types=1);

namespace App\Tests\Identity\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use App\Identity\Infrastructure\Doctrine\DoctrineUserSessionRepository;
use App\Tests\Support\IsolationTestCase;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\AssertionFailedError;
use Symfony\Component\Uid\Uuid;

final class UserSessionIsolationTest extends IsolationTestCase
{
    private static function createSession(User $owner): UserSession
    {
        $session = new UserSession($owner, 'test-'.bin2hex(random_bytes(8)), null);
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $em->persist($session);
        $em->flush();

        return $session;
    }

    private static function repository(): DoctrineUserSessionRepository
    {
        return self::getContainer()->get(DoctrineUserSessionRepository::class);
    }

    public function testOtherUserCannotRevokeSession(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = self::createSession($alice)->getId();
        $uri = '/api/v1/me/sessions/'.$id;

        $this->assertNotVisibleToOtherUser($client, 'DELETE', $uri);
        self::assertNotNull(self::repository()->findOwned($id, $alice), 'A sessão da Alice não pode ter sido apagada.');

        // controlo: a dona consegue terminar a mesma sessão
        $this->requestAs($client, $alice, 'DELETE', $uri);
        self::assertResponseStatusCodeSame(204);
        self::assertNull(self::repository()->findOwned($id, $alice));
    }

    public function testFindOwnedOnlyReturnsResourcesOfOwner(): void
    {
        $alice = $this->createUser();
        $bob = $this->createUser();
        $session = self::createSession($alice);

        self::assertSame($session, self::repository()->findOwned($session->getId(), $alice));
        self::assertNull(self::repository()->findOwned($session->getId(), $bob));
        self::assertNull(self::repository()->findOwned(Uuid::v7(), $alice));
    }

    public function testHelperRejectsUnknownRoute(): void
    {
        $client = static::createClient();

        $this->expectException(AssertionFailedError::class);
        $this->expectExceptionMessage('Não existe nenhuma rota');
        $this->assertNotVisibleToOtherUser($client, 'GET', '/api/v1/rota-que-nao-existe/1');
    }
}
