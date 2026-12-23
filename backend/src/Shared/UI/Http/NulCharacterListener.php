<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * O Postgres não guarda o carácter NUL em colunas de texto: um pedido com ele acabava em 500.
 * Nenhum texto escrito por uma pessoa o tem, por isso recusa-se em todos os pedidos JSON e na query string.
 */
#[AsEventListener(event: KernelEvents::REQUEST, priority: 30)]
final class NulCharacterListener
{
    public function __invoke(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest()) {
            return;
        }
        // "\\u0000" com a barra escapada é texto normal: só conta um número ímpar de barras
        $inBody = 'json' === $request->getContentTypeFormat()
            && 1 === preg_match('/(?<!\\\\)(?:\\\\\\\\)*\\\\u0000/', $request->getContent());
        if ($inBody || str_contains($request->server->getString('QUERY_STRING'), '%00')) {
            throw new BadRequestHttpException('NUL characters are not allowed.');
        }
    }
}
