<?php

declare(strict_types=1);

namespace App\Export\UI\Http;

use App\Audit\Application\AuditLogger;
use App\Export\Application\UserDataExporter;
use App\Identity\Domain\User;
use App\Shared\UI\Http\CodedAccessDenied;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final readonly class ExportController
{
    public function __construct(
        private UserDataExporter $exporter,
        private AuditLogger $audit,
        private EntityManagerInterface $em,
        private ClockInterface $clock,
        private RateLimiterFactoryInterface $dataExportLimiter,
    ) {
    }

    /** A POST, so that it needs the CSRF token: the response has all the user's data. */
    #[Route('/api/v1/me/export', name: 'me_export', methods: ['POST'])]
    public function __invoke(#[CurrentUser] User $user, #[MapQueryParameter] string $format = 'json'): Response
    {
        if (!\in_array($format, ['json', 'csv'], true)) {
            throw new UnprocessableEntityHttpException('format must be "json" or "csv".');
        }
        if (!$user->isEmailVerified()) {
            throw new CodedAccessDenied('EMAIL_NOT_VERIFIED', 'Verify your email first.');
        }
        $limit = $this->dataExportLimiter->create($user->getId()->toRfc4122())->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()), 'Too many exports. Try again later.');
        }

        $now = $this->clock->now()->setTimezone(new \DateTimeZone($user->getTimezone()));
        $data = $this->exporter->collect($user);
        $this->audit->record($user, 'user.exported', 'user', $user->getId(), ['format' => $format]);
        $this->em->flush();

        $name = 'financeflow-export-'.$now->format('Y-m-d');
        if ('json' === $format) {
            $response = new JsonResponse(['exportedAt' => $now->format(\DATE_ATOM)] + $data);
            $filename = $name.'.json';
        } else {
            $response = new Response($this->exporter->toZip($data), 200, ['Content-Type' => 'application/zip']);
            $filename = $name.'.zip';
        }
        // always quoted (HeaderUtils only quotes names that need it); the name is ASCII and generated here
        $response->headers->set('Content-Disposition', \sprintf('attachment; filename="%s"', $filename));
        $response->headers->set('Cache-Control', 'no-store');

        return $response;
    }
}
