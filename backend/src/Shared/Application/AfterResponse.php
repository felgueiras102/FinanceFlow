<?php

declare(strict_types=1);

namespace App\Shared\Application;

use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Trabalho feito depois de a resposta seguir para o cliente (o PHP-FPM fecha-a primeiro).
 * Assim, o tempo de resposta não revela se houve esse trabalho: por exemplo, um email enviado só
 * quando a conta existe. Fora de um pedido HTTP, corre logo.
 */
final class AfterResponse
{
    /** @var list<\Closure(): void> */
    private array $tasks = [];

    public function __construct(private readonly RequestStack $requests, private readonly LoggerInterface $logger)
    {
    }

    /** @param \Closure(): void $task */
    public function run(\Closure $task): void
    {
        if (null === $this->requests->getMainRequest()) {
            $task();

            return;
        }
        $this->tasks[] = $task;
    }

    #[AsEventListener(event: KernelEvents::TERMINATE)]
    public function flush(): void
    {
        $tasks = $this->tasks;
        $this->tasks = [];
        foreach ($tasks as $task) {
            try {
                $task();
            } catch (\Throwable $e) {
                // já não há resposta onde mostrar o erro, e as outras tarefas não têm culpa
                $this->logger->error('A task after the response failed.', ['exception' => $e]);
            }
        }
    }
}
