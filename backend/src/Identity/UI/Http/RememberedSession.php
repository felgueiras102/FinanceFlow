<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;

/**
 * "Manter sessão iniciada": a mesma sessão, só que mais longa.
 *
 * Não usa o remember_me do Symfony de propósito: esse cookie à parte voltava a abrir uma sessão
 * terminada em Perfil → Sessões ativas. Aqui só muda quanto tempo a sessão dura (na base de dados
 * e no cookie), por isso terminar a sessão continua a funcionar.
 */
final readonly class RememberedSession
{
    public const KEY = '_remember';
    /** Sem atividade, sem limite absoluto além deste. */
    public const TTL = 30 * 86400;

    public function __construct(private RequestStack $requests)
    {
    }

    /** O "ttl" do PdoSessionHandler: null usa o session.gc_maxlifetime (30 min sem atividade). */
    public function __invoke(): ?int
    {
        $request = $this->requests->getMainRequest();
        if (null === $request || !$request->hasSession()) {
            return null;
        }

        return self::isRemembered($request->getSession()->get(self::KEY)) ? self::TTL : null;
    }

    public static function isRemembered(mixed $flag): bool
    {
        return true === $flag;
    }

    // prioridade -15: depois da regeneração do ID de sessão (0) e antes do SessionTracker (-20)
    #[AsEventListener(event: LoginSuccessEvent::class, priority: -15)]
    public function onLogin(LoginSuccessEvent $event): void
    {
        $request = $event->getRequest();
        // o login é JSON ({"email", "password", "rememberMe"}); o registo não pede para manter a sessão
        $body = 'json' === $request->getContentTypeFormat() ? json_decode($request->getContent(), true) : null;
        $remember = \is_array($body) && 'auth_login' === $request->attributes->get('_route', 'auth_login')
            && true === ($body['rememberMe'] ?? false);
        $request->getSession()->set(self::KEY, $remember);
    }

    // prioridade -990: antes do SessionListener (-1000) gravar a sessão. Depois de gravada, lê-la
    // voltava a abri-la, e o PHP gravava-a outra vez no fim, já sem pedido (e com o prazo curto).
    #[AsEventListener(event: KernelEvents::RESPONSE, priority: -990)]
    public function rememberForResponse(ResponseEvent $event): void
    {
        $request = $event->getRequest();
        if ($event->isMainRequest() && $request->hasSession(true) && $request->getSession()->isStarted()) {
            $request->attributes->set(self::KEY, self::isRemembered($request->getSession()->get(self::KEY)));
        }
    }

    // prioridade -1010: depois do SessionListener (-1000), que põe o cookie de sessão
    #[AsEventListener(event: KernelEvents::RESPONSE, priority: -1010)]
    public function onResponse(ResponseEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || true !== $request->attributes->get(self::KEY)) {
            return;
        }
        // getName() e getId() não voltam a abrir a sessão
        $session = $request->getSession();
        // cookie persistente e deslizante: cada pedido renova os 30 dias
        $event->getResponse()->headers->setCookie(Cookie::create(
            $session->getName(), $session->getId(), time() + self::TTL, '/', null,
            $request->isSecure(), true, false, Cookie::SAMESITE_LAX,
        ));
    }
}
