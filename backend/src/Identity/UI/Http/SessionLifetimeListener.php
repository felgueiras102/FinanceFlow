<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;

final class SessionLifetimeListener
{
    public const AUTH_AT = '_auth_at';
    private const ABSOLUTE_TTL = 12 * 3600;

    // prioridade negativa: corre depois da regeneração do ID de sessão
    #[AsEventListener(event: LoginSuccessEvent::class, priority: -10)]
    public function onLogin(LoginSuccessEvent $event): void
    {
        $event->getRequest()->getSession()->set(self::AUTH_AT, time());
    }

    // prioridade 20: antes da firewall (8), que assim já encontra a sessão vazia
    #[AsEventListener(event: KernelEvents::REQUEST, priority: 20)]
    public function onRequest(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || !$request->hasPreviousSession()) {
            return;
        }
        $authAt = $request->getSession()->get(self::AUTH_AT);
        if (\is_int($authAt) && time() - $authAt > self::ABSOLUTE_TTL) {
            $request->getSession()->invalidate();
        }
    }
}
