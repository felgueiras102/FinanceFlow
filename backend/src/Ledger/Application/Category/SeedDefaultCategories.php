<?php

declare(strict_types=1);

namespace App\Ledger\Application\Category;

use App\Identity\Domain\Event\UserRegistering;
use App\Identity\Domain\UserRepository;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Yaml\Yaml;

#[AsEventListener]
final readonly class SeedDefaultCategories
{
    public function __construct(
        private UserRepository $users,
        private EntityManagerInterface $em,
        #[Autowire('%kernel.project_dir%/config/default_categories.yaml')] private string $file,
    ) {
    }

    public function __invoke(UserRegistering $event): void
    {
        $user = $this->users->get($event->userId);
        /** @var array<string, array<string, list<string>>> $tree */
        $tree = Yaml::parseFile($this->file);
        foreach ($tree as $kindName => $parents) {
            $kind = CategoryKind::from($kindName);
            foreach ($parents as $name => $children) {
                $parent = new Category($user, $name, $kind);
                $this->em->persist($parent);
                foreach ($children as $child) {
                    $this->em->persist(new Category($user, $child, $kind, $parent));
                }
            }
        }
        $this->em->flush();
    }
}
