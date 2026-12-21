<?php

declare(strict_types=1);

namespace App\Import\UI\Http;

use App\Identity\Domain\User;
use App\Import\Application\ConfirmImport;
use App\Import\Application\CsvFileInspector;
use App\Import\Application\DiscardImport;
use App\Import\Application\ImportDetailOutput;
use App\Import\Application\ImportListItemOutput;
use App\Import\Application\ImportListQuery;
use App\Import\Application\ImportRowOutput;
use App\Import\Application\ImportRowsQuery;
use App\Import\Application\MapImportBatch;
use App\Import\Application\MappingInput;
use App\Import\Application\MappingOutput;
use App\Import\Application\ReviewImportRow;
use App\Import\Application\RowActionInput;
use App\Import\Application\RowCategoryInput;
use App\Import\Application\UploadCsv;
use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ImportRowStatus;
use App\Import\Domain\ImportStatus;
use App\Import\Infrastructure\ImportBatchRepository;
use App\Import\Infrastructure\ImportFiles;
use App\Import\Infrastructure\ImportRowRepository;
use App\Ledger\Infrastructure\CategoryRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/imports')]
final class ImportController extends AbstractController
{
    public function __construct(private readonly ImportBatchRepository $batches, private readonly ImportRowRepository $rows)
    {
    }

    /** Multipart: "file" and "accountId". */
    #[Route('/csv', methods: ['POST'], name: 'import_upload')]
    public function upload(#[CurrentUser] User $user, Request $request, UploadCsv $upload): JsonResponse
    {
        return $this->json($upload($user, $request->files->get('file'), $request->request->get('accountId')), 201);
    }

    #[Route('', methods: ['GET'], name: 'import_list')]
    public function list(
        #[CurrentUser] User $user,
        #[MapQueryString(validationFailedStatusCode: 422)] ImportListQuery $query = new ImportListQuery(),
    ): JsonResponse {
        $page = $this->batches->pageFor($user, $query->page, $query->limit);

        return $this->json([
            'items' => array_map(ImportListItemOutput::from(...), iterator_to_array($page, false)),
            'page' => $query->page,
            'limit' => $query->limit,
            'total' => \count($page),
        ]);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'import_show')]
    public function show(
        Uuid $id,
        #[CurrentUser] User $user,
        CsvFileInspector $inspector,
        ImportFiles $files,
        #[MapQueryString(validationFailedStatusCode: 422)] ImportRowsQuery $query = new ImportRowsQuery(),
    ): JsonResponse {
        $batch = $this->batch($id, $user);
        $status = null === $query->status || '' === $query->status ? null : ImportRowStatus::from($query->status);
        $rows = $this->rows->pageOf($batch, $status, $query->page, $query->limit);
        // the wizard shows the column names again after a page reload, or when it goes back to the mapping
        $preview = \in_array($batch->getStatus(), [ImportStatus::UPLOADED, ImportStatus::VALIDATED], true) && is_file($files->path($batch->getId()))
            ? $inspector->preview($files->path($batch->getId()), $batch->getDelimiter(), $batch->getEncoding())
            : null;

        return $this->json(ImportDetailOutput::toArray($batch, $this->rows->totalsOf($batch), iterator_to_array($rows, false),
            $query->page, $query->limit, \count($rows), $preview));
    }

    #[Route('/{id}/mapping', methods: ['PUT'], requirements: ['id' => Requirement::UUID], name: 'import_map')]
    public function map(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] MappingInput $in, MapImportBatch $map): JsonResponse
    {
        return $this->json(MappingOutput::from($map($this->batch($id, $user), $in)));
    }

    #[Route('/{id}/rows/{rowId}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID, 'rowId' => Requirement::UUID], name: 'import_row_action')]
    public function rowAction(Uuid $id, Uuid $rowId, #[CurrentUser] User $user, #[MapRequestPayload] RowActionInput $in, ReviewImportRow $review): JsonResponse
    {
        $batch = $this->batch($id, $user);
        $action = match ($in->action) {
            'force' => 'force',
            'skip' => 'skip',
            default => 'unforce',
        };

        return $this->json(ImportRowOutput::from($review->act($batch, $this->row($rowId, $batch), $action)));
    }

    #[Route('/{id}/rows/{rowId}/category', methods: ['PUT'], requirements: ['id' => Requirement::UUID, 'rowId' => Requirement::UUID], name: 'import_row_category')]
    public function rowCategory(
        Uuid $id,
        Uuid $rowId,
        #[CurrentUser] User $user,
        #[MapRequestPayload] RowCategoryInput $in,
        CategoryRepository $categories,
        ReviewImportRow $review,
    ): JsonResponse {
        $batch = $this->batch($id, $user);
        $row = $this->row($rowId, $batch);
        $category = null === $in->categoryId ? null
            : $categories->findOwned(Uuid::fromString($in->categoryId), $user) ?? throw new NotFoundHttpException('Category not found.');

        return $this->json(ImportRowOutput::from($review->chooseCategory($batch, $row, $category)));
    }

    #[Route('/{id}/confirm', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'import_confirm')]
    public function confirm(Uuid $id, #[CurrentUser] User $user, ConfirmImport $confirm): JsonResponse
    {
        return $this->json($confirm($this->batch($id, $user)));
    }

    /** 204; 409 IMPORT_ALREADY_CONFIRMED once confirmed (the transactions stay, and so does the batch). */
    #[Route('/{id}', methods: ['DELETE'], requirements: ['id' => Requirement::UUID], name: 'import_discard')]
    public function discard(Uuid $id, #[CurrentUser] User $user, DiscardImport $discard): Response
    {
        $discard($this->batch($id, $user));

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    private function batch(Uuid $id, User $user): ImportBatch
    {
        return $this->batches->findOwned($id, $user) ?? throw new NotFoundHttpException('Import not found.');
    }

    private function row(Uuid $rowId, ImportBatch $batch): ImportRow
    {
        return $this->rows->findInBatch($rowId, $batch) ?? throw new NotFoundHttpException('Row not found.');
    }
}
