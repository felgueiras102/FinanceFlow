<?php

declare(strict_types=1);

namespace App\Import\Domain;

enum ImportStatus: string
{
    case UPLOADED = 'UPLOADED';
    case VALIDATED = 'VALIDATED';
    case CONFIRMED = 'CONFIRMED';
    case EXPIRED = 'EXPIRED';
}
