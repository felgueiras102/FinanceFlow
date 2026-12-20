<?php

declare(strict_types=1);

namespace App\Import\Domain;

enum ImportRowStatus: string
{
    case VALID = 'VALID';
    case INVALID = 'INVALID';
    case DUPLICATE = 'DUPLICATE';
    case SKIPPED = 'SKIPPED';
    case IMPORTED = 'IMPORTED';
}
