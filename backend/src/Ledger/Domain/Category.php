<?php

declare(strict_types=1);

namespace App\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Shared\Domain\UserOwned;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

#[ORM\Entity(repositoryClass: CategoryRepository::class)]
#[ORM\Index(name: 'idx_category_user', columns: ['user_id'])]
class Category implements UserOwned
{
    #[ORM\Id, ORM\Column(type: UuidType::NAME)] private Uuid $id;
    #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)] private User $user;
    #[ORM\Column(length: 100)] private string $name;
    // Não se altera depois de criada: mudaria o significado das transações e das subcategorias.
    #[ORM\Column(enumType: CategoryKind::class)] private CategoryKind $kind;
    #[ORM\ManyToOne(targetEntity: self::class, inversedBy: 'children')] private ?Category $parent = null;
    /** @var Collection<int, Category> */
    #[ORM\OneToMany(targetEntity: self::class, mappedBy: 'parent')] private Collection $children;
    #[ORM\Column] private bool $archived = false;
    public function __construct(User $user, string $name, CategoryKind $kind, ?self $parent = null)
    {
        $this->id = Uuid::v7();
        $this->user = $user;
        $this->rename($name);
        $this->kind = $kind;
        $this->children = new ArrayCollection();
        $this->moveTo($parent);
    }

    /** Com null, passa a categoria de topo. */
    public function moveTo(?self $parent): void
    {
        if (null !== $parent) {
            if ($parent === $this) {
                throw new \DomainException('A category cannot be its own parent.');
            }
            if (!$parent->getOwnerId()->equals($this->getOwnerId())) {
                throw new \DomainException('Parent belongs to another user.');
            }
            if ($parent->kind !== $this->kind) {
                throw new \DomainException('Parent must have the same kind.');
            }
            if ($parent->archived) {
                throw new \DomainException('Parent is archived.');
            }
            if (null !== $parent->parent) {
                throw new \DomainException('Maximum depth is 2.');
            }
            if (!$this->children->isEmpty()) {
                throw new \DomainException('A category with subcategories cannot become a subcategory.');
            }
        }

        $this->parent?->children->removeElement($this);
        $this->parent = $parent;
        $parent?->children->add($this);
    }

    public function rename(string $name): void
    {
        $this->name = trim($name);
    }

    public function archive(): void
    {
        $this->archived = true;
    }

    /** Uma subcategoria só volta depois da mãe: senão ficava ativa dentro de uma arquivada. */
    public function unarchive(): void
    {
        if (true === $this->parent?->archived) {
            throw new \DomainException('Parent is archived.');
        }
        $this->archived = false;
    }

    public function hasActiveChildren(): bool
    {
        return $this->children->exists(static fn (int $key, self $child): bool => !$child->archived);
    }

    public function getId(): Uuid
    {
        return $this->id;
    }

    public function getOwnerId(): Uuid
    {
        return $this->user->getId();
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function getKind(): CategoryKind
    {
        return $this->kind;
    }

    public function getParent(): ?self
    {
        return $this->parent;
    }

    public function isArchived(): bool
    {
        return $this->archived;
    }
}
