<?php

declare(strict_types=1);

namespace App\Reporting\Application;

/** Uma subcategoria: percent é a parte do total geral do relatório (não da mãe). */
final readonly class CategoryChildTotalOutput
{
    public function __construct(
        public string $categoryId,
        public string $name,
        public string $total,
        public string $percent,
    ) {
    }
}
