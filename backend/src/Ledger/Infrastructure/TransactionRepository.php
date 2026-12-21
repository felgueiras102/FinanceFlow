<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Application\HasTransactionsQuery;
use App\Identity\Domain\User;
use App\Ledger\Application\Transaction\TransactionFilter;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\Transaction;
use App\Ledger\Domain\TransactionType;
use App\Shared\Infrastructure\Doctrine\FindsOwned;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\QueryBuilder;
use Doctrine\ORM\Tools\Pagination\Paginator;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Types\UuidType;

/** @extends ServiceEntityRepository<Transaction> */
final class TransactionRepository extends ServiceEntityRepository implements HasTransactionsQuery
{
    /** @use FindsOwned<Transaction> */
    use FindsOwned;

    private const SORT = ['date' => 't.transactionDate', 'amount' => 't.amount'];

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Transaction::class);
    }

    public function forUser(User $user): bool
    {
        return null !== $this->createQueryBuilder('t')->select('t.id')
            ->andWhere('t.user = :user')->setParameter('user', $user->getId(), UuidType::NAME)
            ->setMaxResults(1)
            ->getQuery()->getOneOrNullResult();
    }

    /** @return Paginator<Transaction> */
    public function search(User $user, TransactionFilter $filter): Paginator
    {
        $qb = $this->filtered($user, $filter);
        // Sem conta nem tipo escolhidos, uma transferência é uma linha só ("Conta à ordem → Poupança"):
        // fica a perna de saída. O saldo do período (netOf) continua a contar as duas.
        if (!$filter->accountId && !$filter->type) {
            $qb->andWhere('t.transfer IS NULL OR t.type <> :transferIn')
                ->setParameter('transferIn', TransactionType::TRANSFER_IN);
        }
        $qb->orderBy(self::SORT[$filter->sort], $filter->direction)
            ->addOrderBy('t.id', 'DESC')   // desempate: ordem estável entre páginas
            ->setFirstResult(($filter->page - 1) * $filter->limit)
            ->setMaxResults($filter->limit);

        /** @var Paginator<Transaction> $page */
        $page = new Paginator($qb, fetchJoinCollection: false);

        return $page;
    }

    /**
     * Entradas − saídas de todas as transações do filtro (não só da página), com o sinal com que
     * mexem no saldo. Um estorno e a original anulam-se; as duas pernas de uma transferência
     * também, quando as duas contas entram no filtro. Ex.: "-412.30".
     */
    public function netOf(User $user, TransactionFilter $filter): string
    {
        /** @var numeric-string|null $sum */
        $sum = $this->filtered($user, $filter)
            ->select("SUM(CASE WHEN t.type IN ('INCOME', 'TRANSFER_IN') THEN t.amount ELSE -t.amount END)")
            ->getQuery()->getSingleScalarResult();

        return (string) BigDecimal::of($sum ?? '0')->toScale(2, RoundingMode::HalfUp);
    }

    private function filtered(User $user, TransactionFilter $filter): QueryBuilder
    {
        $qb = $this->createQueryBuilder('t')
            ->andWhere('t.user = :user')->setParameter('user', $user->getId(), UuidType::NAME);

        if ($filter->accountId) {
            $qb->andWhere('t.account = :account')->setParameter('account', $filter->accountId, UuidType::NAME);
        }
        if ($filter->categoryId) {
            // a hierarquia tem no máximo 2 níveis: basta a própria categoria e as filhas
            $qb->andWhere('IDENTITY(t.category) IN (SELECT c.id FROM '.Category::class.' c WHERE c.user = :user AND (c.id = :category OR c.parent = :category))')
                ->setParameter('category', $filter->categoryId, UuidType::NAME);
        }
        if ($filter->type) {
            $qb->andWhere('t.type = :type')->setParameter('type', TransactionType::from($filter->type));
        }
        if ($filter->from) {
            $qb->andWhere('t.transactionDate >= :from')->setParameter('from', new \DateTimeImmutable($filter->from), Types::DATE_IMMUTABLE);
        }
        if ($filter->to) {
            $qb->andWhere('t.transactionDate <= :to')->setParameter('to', new \DateTimeImmutable($filter->to), Types::DATE_IMMUTABLE);
        }
        if (null !== $filter->q && '' !== $filter->q) {   // "0" é uma pesquisa válida
            // "farmacia" encontra "Farmácia": os extratos dos bancos vêm muitas vezes sem acentos
            $qb->andWhere('FOLD_ACCENTS(t.description) LIKE FOLD_ACCENTS(:q)')
                ->setParameter('q', '%'.addcslashes($filter->q, '%_\\').'%');
        }

        return $qb;
    }
}
