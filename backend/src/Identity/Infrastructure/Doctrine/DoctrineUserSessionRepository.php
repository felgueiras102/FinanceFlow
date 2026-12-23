<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Doctrine;

use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<UserSession> */
final class DoctrineUserSessionRepository extends ServiceEntityRepository
{
    /** @use FindsOwned<UserSession> */
    use FindsOwned;

    // gc_maxlifetime (30 min) mais 1 min, porque o SessionTracker só grava o último acesso uma vez por minuto
    private const IDLE_TTL = '-31 minutes';
    private const ABSOLUTE_TTL = '-12 hours';   // igual ao SessionLifetimeListener
    private const LONGEST_NORMAL_TTL = 12 * 3600;   // com um prazo maior, é uma sessão "Manter sessão iniciada"

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, UserSession::class);
    }

    /** @return list<UserSession> sessões ainda válidas, a mais recente primeiro */
    public function findActiveFor(User $user): array
    {
        // Apaga as que já expiraram por inatividade ou por idade. As de "Manter sessão iniciada" têm
        // outro prazo (RememberedSession), que só a tabela do PdoSessionHandler conhece: lá, o
        // sess_lifetime é a data de expiração, por isso a diferença para o sess_time é o prazo dado.
        $this->getEntityManager()->getConnection()->executeStatement(
            <<<'SQL'
                DELETE FROM user_session us
                 WHERE us.user_id = :user
                   AND (us.last_seen_at < :idle OR us.created_at < :absolute)
                   AND NOT EXISTS (SELECT 1 FROM sessions s
                                    WHERE s.sess_id = us.session_id
                                      AND s.sess_lifetime > :now
                                      AND s.sess_lifetime - s.sess_time > :longest)
                SQL,
            [
                'user' => $user->getId()->toRfc4122(),
                'idle' => new \DateTimeImmutable(self::IDLE_TTL),
                'absolute' => new \DateTimeImmutable(self::ABSOLUTE_TTL),
                'now' => time(),
                'longest' => self::LONGEST_NORMAL_TTL,
            ],
            ['idle' => Types::DATETIME_IMMUTABLE, 'absolute' => Types::DATETIME_IMMUTABLE],
        );

        return $this->findBy(['user' => $user], ['lastSeenAt' => 'DESC']);
    }
}
