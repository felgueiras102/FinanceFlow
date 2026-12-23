<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Identity\Domain\UserRepository;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** Contas criadas pela API, prontas a entrar: o login só aceita emails confirmados. */
trait RegistersUsers
{
    /** Regista e confirma o email. Não abre sessão. Envia um email (o do link de confirmação). */
    private static function registerVerified(KernelBrowser $client, string $email, string $password): void
    {
        $client->jsonRequest('POST', '/api/v1/auth/register', ['email' => $email, 'password' => $password]);
        self::assertResponseStatusCodeSame(202);

        $users = self::getContainer()->get(UserRepository::class);
        $user = $users->findOneByEmail($email);
        self::assertNotNull($user);
        $user->markEmailVerified(new \DateTimeImmutable());
        $users->save($user);
    }
}
