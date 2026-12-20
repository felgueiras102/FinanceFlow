<?php

declare(strict_types=1);

namespace App\Import\Infrastructure;

use App\Import\Domain\ImportBatch;
use App\Import\Domain\ImportRow;
use App\Import\Domain\ImportRowStatus;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\Tools\Pagination\Paginator;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * The rows are reached through their batch: callers load the batch with findOwned() first.
 *
 * @extends ServiceEntityRepository<ImportRow>
 */
final class ImportRowRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ImportRow::class);
    }

    /** @return Paginator<ImportRow> by row number */
    public function pageOf(ImportBatch $batch, ?ImportRowStatus $status, int $page, int $limit): Paginator
    {
        $qb = $this->createQueryBuilder('r')
            ->leftJoin('r.category', 'c')->addSelect('c')
            ->andWhere('r.batch = :batch')->setParameter('batch', $batch->getId(), UuidType::NAME)
            ->orderBy('r.rowNumber', 'ASC')
            ->setFirstResult(($page - 1) * $limit)
            ->setMaxResults($limit);
        if (null !== $status) {
            $qb->andWhere('r.status = :status')->setParameter('status', $status);
        }

        /** @var Paginator<ImportRow> $result */
        $result = new Paginator($qb, fetchJoinCollection: false);

        return $result;
    }

    public function findInBatch(Uuid $rowId, ImportBatch $batch): ?ImportRow
    {
        /** @var ImportRow|null $row */
        $row = $this->createQueryBuilder('r')
            ->andWhere('r.id = :id')->setParameter('id', $rowId, UuidType::NAME)
            ->andWhere('r.batch = :batch')->setParameter('batch', $batch->getId(), UuidType::NAME)
            ->getQuery()->getOneOrNullResult();

        return $row;
    }

    /** @return array<string, int> row status => number of rows */
    public function countByStatus(ImportBatch $batch): array
    {
        /** @var array<string, int|string> $counts */
        $counts = $this->getEntityManager()->getConnection()->fetchAllKeyValue(
            'SELECT status, COUNT(*) FROM import_row WHERE batch_id = ? GROUP BY status',
            [$batch->getId()->toRfc4122()],
        );

        return array_map(intval(...), $counts);
    }

    /** @return list<ImportRow> the first VALID rows, with their category, by row number */
    public function validOf(ImportBatch $batch, int $limit): array
    {
        /** @var list<ImportRow> $rows */
        $rows = $this->createQueryBuilder('r')
            ->leftJoin('r.category', 'c')->addSelect('c')
            ->andWhere('r.batch = :batch')->setParameter('batch', $batch->getId(), UuidType::NAME)
            ->andWhere('r.status = :status')->setParameter('status', ImportRowStatus::VALID)
            ->orderBy('r.rowNumber', 'ASC')
            ->setMaxResults($limit)
            ->getQuery()->getResult();

        return $rows;
    }

    /**
     * Totals of the rows that will be imported (VALID) or were imported (IMPORTED).
     *
     * @return array{inflow: numeric-string, outflow: numeric-string, first_date: ?string, last_date: ?string, uncategorized: int}
     */
    public function totalsOf(ImportBatch $batch): array
    {
        /** @var array{inflow: numeric-string, outflow: numeric-string, first_date: ?string, last_date: ?string, uncategorized: int|string} $row */
        $row = $this->getEntityManager()->getConnection()->fetchAssociative(<<<'SQL'
            SELECT COALESCE(SUM(r.amount) FILTER (WHERE r.amount > 0), 0)  AS inflow,
                   COALESCE(-SUM(r.amount) FILTER (WHERE r.amount < 0), 0) AS outflow,
                   MIN(r.transaction_date) AS first_date,
                   MAX(r.transaction_date) AS last_date,
                   COUNT(*) FILTER (WHERE c.id IS NULL OR c.archived)     AS uncategorized
              FROM import_row r
              LEFT JOIN category c ON c.id = r.category_id
             WHERE r.batch_id = ? AND r.status IN ('VALID', 'IMPORTED')
            SQL, [$batch->getId()->toRfc4122()]);

        return [...$row, 'uncategorized' => (int) $row['uncategorized']];
    }
}
