<?php

declare(strict_types=1);

namespace App\Ledger\Domain\Recurrence;

/** Pausar ou retomar uma regra no estado errado. A API responde 409, não 422. */
final class InvalidRecurrenceTransition extends \DomainException
{
}
