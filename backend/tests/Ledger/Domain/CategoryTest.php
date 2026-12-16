<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Domain;

use App\Identity\Domain\User;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use PHPUnit\Framework\TestCase;

final class CategoryTest extends TestCase
{
    private User $user;

    protected function setUp(): void
    {
        $this->user = self::user('a@example.test');
    }

    private static function user(string $email): User
    {
        return new User($email, 'Europe/Lisbon', 'pt-PT', 'EUR');
    }

    private function expense(string $name, ?Category $parent = null): Category
    {
        return new Category($this->user, $name, CategoryKind::EXPENSE, $parent);
    }

    public function testThirdLevelIsRejected(): void
    {
        $rent = $this->expense('Renda', $this->expense('Casa'));

        $this->expectExceptionObject(new \DomainException('Maximum depth is 2.'));
        $this->expense('Renda Lisboa', $rent);
    }

    public function testParentWithChildrenCannotBeMovedUnderAnother(): void
    {
        $home = $this->expense('Casa');
        $this->expense('Renda', $home);

        $this->expectExceptionObject(new \DomainException('A category with subcategories cannot become a subcategory.'));
        $home->moveTo($this->expense('Lazer'));
    }

    public function testParentCanBeMovedAfterItsChildrenLeave(): void
    {
        $home = $this->expense('Casa');
        $rent = $this->expense('Renda', $home);
        $leisure = $this->expense('Lazer');

        $rent->moveTo(null);
        $home->moveTo($leisure);

        self::assertNull($rent->getParent());
        self::assertSame($leisure, $home->getParent());
    }

    public function testIncompatibleKindIsRejected(): void
    {
        $salary = new Category($this->user, 'Salário', CategoryKind::INCOME);

        $this->expectExceptionObject(new \DomainException('Parent must have the same kind.'));
        $this->expense('Supermercado', $salary);
    }

    public function testParentOfAnotherUserIsRejected(): void
    {
        $other = new Category(self::user('b@example.test'), 'Casa', CategoryKind::EXPENSE);

        $this->expectExceptionObject(new \DomainException('Parent belongs to another user.'));
        $this->expense('Renda', $other);
    }

    public function testArchivedParentIsRejected(): void
    {
        $home = $this->expense('Casa');
        $home->archive();

        $this->expectExceptionObject(new \DomainException('Parent is archived.'));
        $this->expense('Renda', $home);
    }

    public function testCategoryCannotBeItsOwnParent(): void
    {
        $home = $this->expense('Casa');

        $this->expectExceptionObject(new \DomainException('A category cannot be its own parent.'));
        $home->moveTo($home);
    }
}
