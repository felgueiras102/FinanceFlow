<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Ledger\Domain\DateBeforeAccountOpening;
use App\Shared\UI\Http\CodedUnprocessable;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Gives the 422 a "code", so that the frontend can show the error on the date field in Portuguese.
 * Runs before the ProblemDetailsListener (priority -64), which writes the response.
 */
#[AsEventListener(event: KernelEvents::EXCEPTION, priority: 0)]
final class DateBeforeAccountOpeningListener
{
    public function __invoke(ExceptionEvent $event): void
    {
        $e = $event->getThrowable();
        if ($e instanceof DateBeforeAccountOpening) {
            $event->setThrowable(new CodedUnprocessable(DateBeforeAccountOpening::PROBLEM_CODE, $e->getMessage(), $e));
        }
    }
}
