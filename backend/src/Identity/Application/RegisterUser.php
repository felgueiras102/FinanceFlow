<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\Event\UserRegistering;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Contracts\EventDispatcher\EventDispatcherInterface;

final readonly class RegisterUser
{
    public function __construct(
        private UserRepository $users,
        private UserPasswordHasherInterface $hasher,
        private EventDispatcherInterface $events,
        private EntityManagerInterface $em,
    ) {
    }

    public function __invoke(RegisterInput $in): User
    {
        if (null !== $this->users->findOneByEmail($in->email)) {
            throw new ConflictHttpException('Email already registered.');
        }

        $user = new User($in->email, $in->timezone, $in->locale, $in->baseCurrency);
        $user->setPasswordHash($this->hasher->hashPassword($user, $in->password));
        $user->rename($in->name);

        $this->em->wrapInTransaction(function () use ($user): void {
            try {
                $this->users->save($user);
            } catch (UniqueConstraintViolationException) {
                // dois registos com o mesmo email ao mesmo tempo: o índice único decide
                throw new ConflictHttpException('Email already registered.');
            }
            $this->events->dispatch(new UserRegistering($user->getId()));
        });

        $this->events->dispatch(new UserRegistered($user->getId()));

        return $user;
    }
}
