<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use App\Ledger\Application\Category\ArchiveCategory;
use App\Ledger\Application\Category\ArchiveCategoryInput;
use App\Ledger\Application\Category\CategoryOutput;
use App\Ledger\Application\Category\CreateCategoryInput;
use App\Ledger\Application\Category\UpdateCategoryInput;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Infrastructure\CategoryRepository;
use App\Shared\UI\Http\CodedConflict;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/categories')]
final class CategoryController extends AbstractController
{
    public function __construct(private CategoryRepository $categories, private EntityManagerInterface $em)
    {
    }

    #[Route('', methods: ['GET'], name: 'category_list')]
    public function list(#[CurrentUser] User $user, #[MapQueryParameter(validationFailedStatusCode: 422)] bool $includeArchived = false): JsonResponse
    {
        return $this->json(array_map(CategoryOutput::from(...), $this->categories->listFor($user, $includeArchived)));
    }

    #[Route('', methods: ['POST'], name: 'category_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateCategoryInput $in): JsonResponse
    {
        $category = new Category($user, $in->name, CategoryKind::from($in->kind), $this->parent($in->parentId, $user));
        $this->assertNameFree($category, $user);
        $this->em->persist($category);
        $this->em->flush();

        return $this->json(CategoryOutput::from($category), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'category_show')]
    public function show(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json(CategoryOutput::from($this->get($id, $user)));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'category_update')]
    public function update(Uuid $id, Request $request, #[CurrentUser] User $user, #[MapRequestPayload] UpdateCategoryInput $in): JsonResponse
    {
        $category = $this->get($id, $user);
        if (null !== $in->name) {
            $category->rename($in->name);
        }
        // "parentId" ausente não mexe no pai; "parentId": null passa a categoria de topo. O DTO não distingue os dois.
        if ($request->getPayload()->has('parentId')) {
            $category->moveTo($this->parent($in->parentId, $user));
        }
        $this->assertNameFree($category, $user);
        $this->em->flush();

        return $this->json(CategoryOutput::from($category));
    }

    #[Route('/{id}/archive', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'category_archive')]
    public function archive(Uuid $id, #[CurrentUser] User $user, ArchiveCategory $archive,
        #[MapRequestPayload] ArchiveCategoryInput $in = new ArchiveCategoryInput()): JsonResponse
    {
        $category = $this->get($id, $user);
        $target = null === $in->reassignToCategoryId ? null : $this->get(Uuid::fromString($in->reassignToCategoryId), $user);

        return $this->json(['archived' => true, 'movedTransactions' => $archive($category, $target, $user)]);
    }

    #[Route('/{id}/unarchive', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'category_unarchive')]
    public function unarchive(Uuid $id, #[CurrentUser] User $user, AuditLogger $audit): JsonResponse
    {
        $category = $this->get($id, $user);
        if ($category->isArchived()) {
            $category->unarchive();
            $this->assertNameFree($category, $user);   // o nome pode ter sido usado entretanto
            $audit->record($user, 'category.unarchived', 'category', $category->getId());
            $this->em->flush();
        }

        return $this->json(CategoryOutput::from($category));
    }

    /** Two active categories with the same name side by side cannot be told apart in the lists. */
    private function assertNameFree(Category $category, User $user): void
    {
        if ($this->categories->nameTaken($user, $category->getKind(), $category->getParent(), $category->getName(), $category)) {
            throw new CodedConflict('CATEGORY_NAME_TAKEN', 'A category with this name already exists here.');
        }
    }

    private function parent(?string $id, User $user): ?Category
    {
        return null === $id ? null : $this->get(Uuid::fromString($id), $user);
    }

    private function get(Uuid $id, User $user): Category
    {
        return $this->categories->findOwned($id, $user) ?? throw new NotFoundHttpException('Category not found.');
    }
}
