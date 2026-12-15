<?php

declare(strict_types=1);

namespace App\Tests\Shared\Infrastructure\Security;

use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use App\Shared\Infrastructure\Security\OwnerVoter;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Security\Core\Authentication\Token\NullToken;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;
use Symfony\Component\Security\Core\Authorization\Voter\VoterInterface;

final class OwnerVoterTest extends TestCase
{
    private static function user(string $email): User
    {
        return new User($email, 'Europe/Lisbon', 'pt-PT', 'EUR');
    }

    /** @return iterable<string, array{string}> */
    public static function attributes(): iterable
    {
        yield 'ver' => [OwnerVoter::VIEW];
        yield 'editar' => [OwnerVoter::EDIT];
    }

    #[DataProvider('attributes')]
    public function testOnlyOwnerIsGranted(string $attribute): void
    {
        $alice = self::user('alice@example.test');
        $bob = self::user('bob@example.test');
        $resource = new UserSession($alice, 'session-id', null);
        $voter = new OwnerVoter();

        self::assertSame(VoterInterface::ACCESS_GRANTED, $voter->vote(new UsernamePasswordToken($alice, 'api'), $resource, [$attribute]));
        self::assertSame(VoterInterface::ACCESS_DENIED, $voter->vote(new UsernamePasswordToken($bob, 'api'), $resource, [$attribute]));
        self::assertSame(VoterInterface::ACCESS_DENIED, $voter->vote(new NullToken(), $resource, [$attribute]));
    }

    public function testAbstainsOnOtherAttributesAndSubjects(): void
    {
        $alice = self::user('alice@example.test');
        $token = new UsernamePasswordToken($alice, 'api');
        $voter = new OwnerVoter();

        self::assertSame(VoterInterface::ACCESS_ABSTAIN, $voter->vote($token, new UserSession($alice, 'session-id', null), ['ROLE_USER']));
        self::assertSame(VoterInterface::ACCESS_ABSTAIN, $voter->vote($token, new \stdClass(), [OwnerVoter::VIEW]));
    }
}
