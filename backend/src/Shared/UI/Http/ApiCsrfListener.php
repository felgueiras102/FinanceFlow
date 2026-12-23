<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Csrf\CsrfToken;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

// Prioridade 10: corre antes da firewall (8). Assim o logout, que a firewall trata, também fica protegido.
#[AsEventListener(event: KernelEvents::REQUEST, priority: 10)]
final readonly class ApiCsrfListener
{
    public const HEADER = 'X-CSRF-Token';

    /** Exceções documentadas em docs/architecture.md ("Proteção CSRF"). */
    private const EXCLUDED = ['/api/v1/auth/login', '/api/v1/auth/register'];

    public function __construct(private CsrfTokenManagerInterface $csrf)
    {
    }

    public function __invoke(RequestEvent $event): void
    {
        $r = $event->getRequest();
        // descodificado, como o router faz: "/api/%761/me" é a mesma rota que "/api/v1/me"
        $path = rawurldecode($r->getPathInfo());
        if (!$event->isMainRequest() || $r->isMethodSafe()
            || !str_starts_with($path, '/api/v1/')
            || \in_array($path, self::EXCLUDED, true)) {
            return;
        }

        $token = new CsrfToken('api', (string) $r->headers->get(self::HEADER));
        if (!$this->csrf->isTokenValid($token)) {
            throw new CodedAccessDenied('CSRF_INVALID', 'Invalid CSRF token.');
        }
    }
}
