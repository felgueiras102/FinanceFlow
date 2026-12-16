<?php

declare(strict_types=1);

namespace App\Tests\Shared\UI\Http;

use App\Shared\UI\Http\ProblemDetailsListener;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;

final class ProblemDetailsListenerTest extends TestCase
{
    public function testInternalErrorsAreHiddenWithoutDebug(): void
    {
        $event = new ExceptionEvent(
            $this->createStub(HttpKernelInterface::class),
            Request::create('/api/v1/anything'),
            HttpKernelInterface::MAIN_REQUEST,
            new \RuntimeException('SQLSTATE secret details'),
        );

        (new ProblemDetailsListener(debug: false))($event);

        $response = $event->getResponse();
        self::assertNotNull($response);
        self::assertSame(500, $response->getStatusCode());
        self::assertStringNotContainsString('SQLSTATE', (string) $response->getContent());
        self::assertStringContainsString('Unexpected error.', (string) $response->getContent());
    }

    public function testDomainExceptionsReturn422WithTheirMessage(): void
    {
        $event = new ExceptionEvent(
            $this->createStub(HttpKernelInterface::class),
            Request::create('/api/v1/anything'),
            HttpKernelInterface::MAIN_REQUEST,
            new \DomainException('Amount must be greater than zero.'),
        );

        (new ProblemDetailsListener(debug: false))($event);

        $response = $event->getResponse();
        self::assertNotNull($response);
        self::assertSame(422, $response->getStatusCode());
        self::assertSame('application/problem+json', $response->headers->get('Content-Type'));
        self::assertStringContainsString('Amount must be greater than zero.', (string) $response->getContent());
    }
}
