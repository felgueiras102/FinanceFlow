<?php

declare(strict_types=1);

namespace App\Import\Application;

use Symfony\Component\Validator\Constraints as Assert;

/** Query of GET /imports. */
final readonly class ImportListQuery
{
    public function __construct(
        #[Assert\Range(min: 1, max: 1_000_000)] public int $page = 1,
        #[Assert\Range(min: 1, max: 100)] public int $limit = 20,
    ) {
    }
}
