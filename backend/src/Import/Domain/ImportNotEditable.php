<?php

declare(strict_types=1);

namespace App\Import\Domain;

/**
 * The import is in a state that does not allow the change. The API answers 409, with the
 * problem code: IMPORT_EXPIRED, IMPORT_NOT_MAPPED, IMPORT_ALREADY_CONFIRMED or IMPORT_NOT_EDITABLE.
 */
final class ImportNotEditable extends \DomainException
{
    public function __construct(string $message, public readonly string $problemCode = 'IMPORT_NOT_EDITABLE')
    {
        parent::__construct($message);
    }

    public static function expired(): self
    {
        return new self('This import has expired.', 'IMPORT_EXPIRED');
    }
}
