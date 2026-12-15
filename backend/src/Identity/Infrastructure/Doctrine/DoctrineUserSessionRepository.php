<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Doctrine;

use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<UserSession> */
final class DoctrineUserSessionRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<UserSession> */
    use FindsOwned;

    // gc_maxlifetime (30 min) mais 1 min, porque o SessionTracker só grava o último acesso uma vez por minuto
    private const IDLE_TTL = '-31 minutes';
    private const ABSOLUTE_TTL = '-12 hours';   // igual ao SessionLifetimeListener

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, UserSession::class);
    }

    /** @return list<UserSession> sessões ainda válidas, a mais recente primeiro */
    public function findActiveFor(User $user): array
    {
        // apaga as que já expiraram por inatividade ou por idade
        $this->createQueryBuilder('s')->delete()
            ->where('s.user = :user')
            ->andWhere('s.lastSeenAt < :idle OR s.createdAt < :absolute')
            ->setParameter('user', $user->getId(), UuidType::NAME)
            ->setParameter('idle', new \DateTimeImmutable(self::IDLE_TTL))
            ->setParameter('absolute', new \DateTimeImmutable(self::ABSOLUTE_TTL))
            ->getQuery()->execute();

        return $this->findBy(['user' => $user], ['lastSeenAt' => 'DESC']);
    }
}
