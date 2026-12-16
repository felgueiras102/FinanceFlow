<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use App\Ledger\Domain\Category;

final readonly class CategoryOutput
{
    public function __construct(
        public string $id,
        public string $name,
        public string $kind,
        public ?string $parentId,
        public bool $archived,
    ) {
    }

    public static function from(Category $c): self
    {
        return new self((string) $c->getId(), $c->getName(), $c->getKind()->value,
            $c->getParent()?->getId()->toRfc4122(), $c->isArchived());
    }
}
