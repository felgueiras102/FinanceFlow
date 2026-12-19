<?php

declare(strict_types=1);

namespace App\Reporting\Application;

/** Uma categoria de topo: total = o que foi lançado diretamente nela + a soma das subcategorias. */
final readonly class CategoryTotalOutput
{
    /** @param list<CategoryChildTotalOutput> $children por total decrescente (empate: nome) */
    public function __construct(
        public string $categoryId,
        public string $name,
        public string $total,
        public string $percent,
        public array $children,
    ) {
    }
}
