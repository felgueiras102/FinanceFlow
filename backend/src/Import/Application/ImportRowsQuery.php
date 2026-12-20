<?php

declare(strict_types=1);

namespace App\Import\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Query of GET /imports/{id}: one page of rows, optionally of one status. */
final readonly class ImportRowsQuery
{
    public function __construct(
        #[Assert\Range(min: 1, max: 1_000_000)] public int $page = 1,
        #[Assert\Range(min: 1, max: 100)] public int $limit = 50,
        #[Assert\Choice(choices: ['', 'VALID', 'INVALID', 'DUPLICATE', 'SKIPPED', 'IMPORTED'])] public ?string $status = null,
    ) {
    }
}
