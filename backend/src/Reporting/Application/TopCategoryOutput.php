<?php

declare(strict_types=1);

namespace App\Reporting\Application;

/** Uma categoria de topo com o gasto dela e das subcategorias. */
final readonly class TopCategoryOutput
{
    public function __construct(public string $categoryId, public string $name, public string $total)
    {
    }
}
