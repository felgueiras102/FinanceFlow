<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Cabeçalhos de segurança nas respostas da API (#67). Aqui, e não só no Nginx, para se poderem
 * testar. O Nginx de produção junta os da SPA (docker/prod/security-headers.conf).
 *
 * Corre depois do NelmioCorsBundle (prioridade 0), para ver os cabeçalhos CORS que ele pôs.
 */
#[AsEventListener(event: KernelEvents::RESPONSE, priority: -10)]
final class SecurityHeadersListener
{
    public const string API_CSP = "default-src 'none'; frame-ancestors 'none'";

    public function __invoke(ResponseEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }
        $request = $event->getRequest();
        $headers = $event->getResponse()->headers;

        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $headers->set('X-Frame-Options', 'DENY');
        $headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        // JSON não carrega nada: CSP fechada. O Swagger UI (/api/doc, só em dev) fica de fora.
        if (str_starts_with($request->getPathInfo(), '/api/v1/')) {
            $headers->set('Content-Security-Policy', self::API_CSP);
        }
        // os browsers ignoram o HSTS em HTTP; atrás do proxy, o isSecure() depende do trusted_proxies
        if ($request->isSecure()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }
        // Origem recusada: o Nelmio não põe o Allow-Origin, mas deixa os outros Access-Control-*.
        // Sem o Allow-Origin não servem para nada, por isso a resposta não leva nenhum.
        if (!$headers->has('Access-Control-Allow-Origin')) {
            foreach (array_keys($headers->all()) as $name) {
                if (str_starts_with($name, 'access-control-')) {
                    $headers->remove($name);
                }
            }
        }
    }
}
