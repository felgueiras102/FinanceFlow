<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;
use Symfony\Component\Security\Http\Event\LogoutEvent;

final readonly class AuditAuthListener
{
    public function __construct(private AuditLogger $audit, private EntityManagerInterface $em)
    {
    }

    #[AsEventListener]
    public function onLogin(LoginSuccessEvent $event): void
    {
        $user = $event->getUser();
        if ($user instanceof User) {
            $this->audit->record($user, 'auth.login', 'user', $user->getId());
            $this->em->flush();
        }
    }

    #[AsEventListener]
    public function onLogout(LogoutEvent $event): void
    {
        $user = $event->getToken()?->getUser();
        if ($user instanceof User) {
            $this->audit->record($user, 'auth.logout', 'user', $user->getId());
            $this->em->flush();
        }
    }
}
