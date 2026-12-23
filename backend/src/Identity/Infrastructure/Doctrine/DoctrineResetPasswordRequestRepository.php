<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Doctrine;

use App\Identity\Domain\ResetPasswordRequest;
use App\Identity\Domain\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use SymfonyCasts\Bundle\ResetPassword\Persistence\Repository\ResetPasswordRequestRepositoryTrait;
use SymfonyCasts\Bundle\ResetPassword\Persistence\ResetPasswordRequestRepositoryInterface;

/**
 * @extends ServiceEntityRepository<ResetPasswordRequest>
 *
 * @implements ResetPasswordRequestRepositoryInterface<User>
 */
final class DoctrineResetPasswordRequestRepository extends ServiceEntityRepository implements ResetPasswordRequestRepositoryInterface
{
    /** @use ResetPasswordRequestRepositoryTrait<User> */
    use ResetPasswordRequestRepositoryTrait;

    /** Tamanho do seletor no início do token (ResetPasswordHelper::SELECTOR_LENGTH, que é privado). */
    private const int SELECTOR_LENGTH = 20;

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ResetPasswordRequest::class);
    }

    public function createResetPasswordRequest(object $user, \DateTimeInterface $expiresAt, string $selector, string $hashedToken): ResetPasswordRequest
    {
        return new ResetPasswordRequest($user, $expiresAt, $selector, $hashedToken);
    }

    /**
     * Fica com o pedido de um token já validado, apagando-o. De vários pedidos ao mesmo tempo com o
     * mesmo token, só um apaga a linha e recebe true: a base de dados faz esperar os outros.
     */
    public function claim(string $token): bool
    {
        return 1 === $this->getEntityManager()->createQuery('DELETE FROM '.ResetPasswordRequest::class.' r WHERE r.selector = :selector')
            ->setParameter('selector', substr($token, 0, self::SELECTOR_LENGTH))
            ->execute();
    }
}
