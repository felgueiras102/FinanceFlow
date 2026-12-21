<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Audit\Application\AuditLogger;
use App\Identity\Domain\User;
use App\Import\Domain\ImportBatch;
use App\Import\Infrastructure\ImportFiles;
use App\Ledger\Infrastructure\AccountRepository;
use App\Shared\UI\Http\CodedAccessDenied;
use App\Shared\UI\Http\CodedUnprocessable;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Uid\Uuid;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\ConstraintViolation;
use Symfony\Component\Validator\ConstraintViolationList;
use Symfony\Component\Validator\ConstraintViolationListInterface;
use Symfony\Component\Validator\Exception\ValidationFailedException;
use Symfony\Component\Validator\Validator\ValidatorInterface;

/** Step 1 of the import: checks the file and creates an UPLOADED batch. */
final readonly class UploadCsv
{
    public const string MAX_SIZE = '5M';
    // what the fileinfo extension reports for CSV files, detected from the content. Other text types
    // (text/html for "<script>" in a description, text/x-php, text/xml) are refused on purpose
    // (tests/Security/MaliciousUploadTest), with their own code: FILE_NOT_CSV, not FILE_BINARY.
    private const array MIME_TYPES = ['text/csv', 'text/plain', 'application/csv', 'text/x-csv', 'application/vnd.ms-excel'];

    public function __construct(
        private AccountRepository $accounts,
        private CsvFileInspector $inspector,
        private ImportFiles $files,
        private EntityManagerInterface $em,
        private ClockInterface $clock,
        private ValidatorInterface $validator,
        private RateLimiterFactoryInterface $csvUploadLimiter,
        private AuditLogger $audit,
    ) {
    }

    public function __invoke(User $user, mixed $file, mixed $accountId): UploadOutput
    {
        if (!$user->isEmailVerified()) {
            throw new CodedAccessDenied('EMAIL_NOT_VERIFIED', 'Verify your email first.');
        }
        $limit = $this->csvUploadLimiter->create($user->getId()->toRfc4122())->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()), 'Too many uploads. Try again later.');
        }

        if (!\is_string($accountId) || !Uuid::isValid($accountId)) {
            throw self::invalidField('accountId', 'This is not a valid UUID.', $accountId);
        }
        $account = $this->accounts->findOwned(Uuid::fromString($accountId), $user)
            ?? throw new NotFoundHttpException('Account not found.');
        if ($account->isArchived()) {
            throw new CodedUnprocessable('ACCOUNT_ARCHIVED', 'Account is archived.');
        }

        if (!$file instanceof UploadedFile) {
            throw self::invalidField('file', 'Choose a CSV file.', null, 'FILE_MISSING');
        }
        $violations = $this->validator->startContext()->atPath('file')->validate($file,
            new Assert\File(maxSize: self::MAX_SIZE, mimeTypes: self::MIME_TYPES, mimeTypesMessage: 'Only CSV files are accepted.'),
        )->getViolations();
        if (\count($violations) > 0) {
            throw self::invalid($violations, $file, self::fileProblemCode($violations, $file));
        }

        $info = $this->inspector->inspect($file->getPathname());
        $batch = new ImportBatch($user, $account, $file->getClientOriginalName(), $info['encoding'], $info['delimiter'],
            $info['totalRows'], $this->clock->now()->setTimezone(new \DateTimeZone('UTC')));
        $size = (int) $file->getSize();
        // the file is moved last: if the move fails, the batch is rolled back; if the commit fails
        // after the move, the hourly sweep deletes the file without a batch
        $this->em->wrapInTransaction(function () use ($user, $batch, $file, $size, $info): void {
            $this->em->persist($batch);
            $this->audit->record($user, 'import.uploaded', 'import_batch', $batch->getId(),
                ['accountId' => $batch->getAccount()->getId()->toRfc4122(), 'filename' => $batch->getFilename(), 'size' => $size, 'rows' => $info['totalRows']]);
            $this->em->flush();
            $this->files->store($file, $batch->getId());
        });

        return UploadOutput::from($batch, $info['preview']);
    }

    private static function invalidField(string $field, string $message, mixed $value, ?string $code = null): UnprocessableEntityHttpException
    {
        return self::invalid(new ConstraintViolationList([new ConstraintViolation($message, $message, [], null, $field, $value)]), $value, $code);
    }

    /** Same Problem Details as #[MapRequestPayload]: the messages go to "errors", and the code to "code". */
    private static function invalid(ConstraintViolationListInterface $violations, mixed $value, ?string $code = null): UnprocessableEntityHttpException
    {
        $previous = new ValidationFailedException($value, $violations);

        return null === $code
            ? new UnprocessableEntityHttpException('The request contains invalid fields.', $previous)
            : new CodedUnprocessable($code, 'The request contains invalid fields.', $previous);
    }

    /**
     * A MIME type that is not text means a binary file, such as an image, a PDF or a spreadsheet.
     * Text that is not CSV (HTML, PHP, XML) is FILE_NOT_CSV: "binary" would be a misleading message.
     * The type is only read for that code: a file over upload_max_filesize never reaches the disk,
     * and reading the type of a missing file throws (a 500 instead of FILE_TOO_LARGE).
     */
    private static function fileProblemCode(ConstraintViolationListInterface $violations, UploadedFile $file): string
    {
        return match ($violations->get(0)->getCode()) {
            Assert\File::EMPTY_ERROR => 'FILE_EMPTY',
            Assert\File::TOO_LARGE_ERROR, (string) \UPLOAD_ERR_INI_SIZE, (string) \UPLOAD_ERR_FORM_SIZE => 'FILE_TOO_LARGE',
            Assert\File::INVALID_MIME_TYPE_ERROR => str_starts_with((string) $file->getMimeType(), 'text/') ? 'FILE_NOT_CSV' : 'FILE_BINARY',
            default => 'FILE_INVALID',
        };
    }
}
