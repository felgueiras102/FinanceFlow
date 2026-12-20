<?php

declare(strict_types=1);

namespace App\Shared\UI\Http;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Validator\Exception\ValidationFailedException;

#[AsEventListener(event: KernelEvents::EXCEPTION, priority: -64)]
final class ProblemDetailsListener
{
    public function __construct(
        #[Autowire('%kernel.debug%')] private readonly bool $debug,
    ) {
    }

    public function __invoke(ExceptionEvent $event): void
    {
        $e = $event->getThrowable();
        $status = match (true) {
            $e instanceof HttpExceptionInterface => $e->getStatusCode(),
            $e instanceof \DomainException => 422, // regra de negócio violada
            default => 500,
        };
        $headers = $e instanceof HttpExceptionInterface ? $e->getHeaders() : [];

        $title = Response::$statusTexts[$status] ?? 'Error';

        $body = [
            'type' => 'about:blank',
            'title' => $title,
            'status' => $status,
            'detail' => $status < 500 || $this->debug ? ($e->getMessage() ?: $title) : 'Unexpected error.',
            'instance' => $event->getRequest()->getPathInfo(),
        ];

        $validation = $e->getPrevious();
        if ($validation instanceof ValidationFailedException) {
            $status = 422;
            $errors = [];
            foreach ($validation->getViolations() as $violation) {
                $errors[$violation->getPropertyPath()][] = (string) $violation->getMessage();
            }
            $body['status'] = $status;
            $body['title'] = Response::$statusTexts[$status];
            $body['detail'] = 'The request contains invalid fields.';
            $body['errors'] = $errors;
        }
        if ($e instanceof HasProblemCode) {
            $body['code'] = $e->getProblemCode();
        }

        $headers['Content-Type'] = 'application/problem+json';
        $event->setResponse(new JsonResponse($body, $status, $headers));
    }
}
