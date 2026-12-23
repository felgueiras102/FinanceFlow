<?php

declare(strict_types=1);

namespace App\Reporting\Application;

/** Uma categoria de topo com o gasto dela e das subcategorias. Null nos dois: as transações sem categoria. */
final readonly class TopCategoryOutput
{
    public function __construct(public ?string $categoryId, public ?string $name, public string $total)
    {
    }
}
