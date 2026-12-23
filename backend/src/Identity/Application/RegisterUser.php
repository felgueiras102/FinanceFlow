<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\Event\UserRegistering;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Contracts\EventDispatcher\EventDispatcherInterface;

/**
 * Cria a conta, ou avisa por email o dono da que já existe. Quem chama não fica a saber qual foi:
 * a resposta e o tempo gasto (o hash é sempre calculado) não podem revelar que contas existem.
 */
final readonly class RegisterUser
{
    public function __construct(
        private UserRepository $users,
        private UserPasswordHasherInterface $hasher,
        private EventDispatcherInterface $events,
        private EntityManagerInterface $em,
        private RegistrationMailer $mailer,
    ) {
    }

    public function __invoke(RegisterInput $in): void
    {
        $user = new User($in->email, $in->timezone, $in->locale, $in->baseCurrency);
        $user->setPasswordHash($this->hasher->hashPassword($user, $in->password));
        $user->rename($in->name);

        $existing = $this->users->findOneByEmail($in->email);
        if (null !== $existing) {
            $this->mailer->onRepeated($existing->getId());

            return;
        }

        try {
            $this->em->wrapInTransaction(function () use ($user): void {
                $this->users->save($user);
                $this->events->dispatch(new UserRegistering($user->getId()));
            });
        } catch (UniqueConstraintViolationException $e) {
            if (!str_contains($e->getMessage(), 'uniq_user_email')) {
                throw $e;
            }

            // dois registos com o mesmo email ao mesmo tempo: o outro ficou com a conta e envia o email
            return;
        }

        $this->events->dispatch(new UserRegistered($user->getId()));
    }
}
