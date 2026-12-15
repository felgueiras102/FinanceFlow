<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserSession;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Session\SessionInterface;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;
use Symfony\Component\Security\Http\Event\LogoutEvent;

/**
 * Regista cada login em user_session e recusa as sessões cuja linha foi apagada.
 * A sessão guarda o ID da sua linha (MARKER); as sessões sem marcador não são verificadas.
 */
final readonly class SessionTracker
{
    private const MARKER = '_user_session_id';
    private const LAST_SYNC = '_user_session_synced_at';
    private const SYNC_INTERVAL = 60;

    public function __construct(private EntityManagerInterface $em, private Connection $db)
    {
    }

    // prioridade -20: depois da regeneração do ID de sessão (0)
    #[AsEventListener(event: LoginSuccessEvent::class, priority: -20)]
    public function onLogin(LoginSuccessEvent $event): void
    {
        $user = $event->getUser();
        if (!$user instanceof User) {
            return;
        }
        $session = $event->getRequest()->getSession();

        // Novo login no mesmo browser, com a mesma conta ou com outra: substitui o registo anterior.
        $this->forget($session);

        $userSession = new UserSession($user, $session->getId(), $event->getRequest()->headers->get('User-Agent'));
        $this->em->persist($userSession);
        $this->em->flush();

        $session->set(self::MARKER, (string) $userSession->getId());
        $session->set(self::LAST_SYNC, time());
    }

    // prioridade 9: antes da firewall (8), que assim já encontra vazia uma sessão terminada
    #[AsEventListener(event: KernelEvents::REQUEST, priority: 9)]
    public function onRequest(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || !$request->hasPreviousSession()) {
            return;
        }
        $session = $request->getSession();
        $id = $session->get(self::MARKER);
        if (null === $id) {
            return;
        }

        if (false === $this->db->fetchOne('SELECT 1 FROM user_session WHERE id = :id', ['id' => $id])) {
            $session->invalidate();

            return;
        }

        $lastSync = $session->get(self::LAST_SYNC);
        if (!\is_int($lastSync) || time() - $lastSync >= self::SYNC_INTERVAL) {
            $this->db->executeStatement(
                'UPDATE user_session SET last_seen_at = :now WHERE id = :id',
                ['now' => new \DateTimeImmutable(), 'id' => $id],
                ['now' => Types::DATETIME_IMMUTABLE],
            );
            $session->set(self::LAST_SYNC, time());
        }
    }

    // prioridade 10: antes de a firewall invalidar a sessão (0)
    #[AsEventListener(event: LogoutEvent::class, priority: 10)]
    public function onLogout(LogoutEvent $event): void
    {
        $this->forget($event->getRequest()->getSession());
    }

    private function forget(SessionInterface $session): void
    {
        $id = $session->get(self::MARKER);
        if (null !== $id) {
            $this->db->executeStatement('DELETE FROM user_session WHERE id = :id', ['id' => $id]);
        }
    }
}
