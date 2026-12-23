<?php

declare(strict_types=1);

namespace App\Ledger\Infrastructure;

use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;

/**
 * saldo = saldo de abertura + Σ(INCOME, TRANSFER_IN) − Σ(EXPENSE, TRANSFER_OUT).
 *
 * Calculado em cada leitura, nunca guardado. Os estornos contam: a original e a compensatória
 * anulam-se, por isso não se filtra por status.
 *
 * Sem $asOf é o saldo de hoje, no fuso do utilizador: uma transação com data futura ainda não
 * mexe no saldo, tal como nos relatórios.
 *
 * A mesma query conta as transações de cada conta (todas as linhas, estornos e pernas incluídos,
 * tal como aparecem na lista de transações). Com $asOf conta só as que existem até essa data.
 */
final readonly class AccountBalances
{
    public function __construct(private Connection $conn, private UserClock $clock)
    {
    }

    /**
     * Uma só query para todas as contas do utilizador, arquivadas incluídas.
     *
     * @param ?\DateTimeImmutable $asOf inclusivo: conta as transações dessa data; null é hoje
     *
     * @return array<string, Money> saldo por id de conta (RFC 4122)
     */
    public function forUser(User $user, ?\DateTimeImmutable $asOf = null): array
    {
        return array_map(static fn (AccountSummary $s): Money => $s->balance, $this->summariesForUser($user, $asOf));
    }

    public function for(Account $account, ?\DateTimeImmutable $asOf = null): Money
    {
        return $this->summaryFor($account, $asOf)->balance;
    }

    /** @return array<string, AccountSummary> saldo e número de transações por id de conta */
    public function summariesForUser(User $user, ?\DateTimeImmutable $asOf = null): array
    {
        return $this->query($user, null, $asOf);
    }

    public function summaryFor(Account $account, ?\DateTimeImmutable $asOf = null): AccountSummary
    {
        $id = $account->getId()->toRfc4122();

        return $this->query($account->getUser(), $id, $asOf)[$id];
    }

    /** Soma de todas as contas (v1: uma só moeda por utilizador, a moeda base). */
    public function totalFor(User $user, ?\DateTimeImmutable $asOf = null): Money
    {
        $total = Money::zero($user->getBaseCurrency());
        foreach ($this->forUser($user, $asOf) as $balance) {
            $total = $total->plus($balance);
        }

        return $total;
    }

    /** @return array<string, AccountSummary> */
    private function query(User $user, ?string $accountId, ?\DateTimeImmutable $asOf): array
    {
        $params = [
            'userId' => $user->getId()->toRfc4122(),
            'asOf' => ($asOf ?? $this->clock->today($user))->format('Y-m-d'),
        ];
        // os filtros são strings fixas do código; os valores vão sempre como parâmetros
        $accountFilter = '';
        if (null !== $accountId) {
            $accountFilter = 'AND a.id = :accountId';
            $params['accountId'] = $accountId;
        }
        // no ON e não no WHERE: assim as contas sem movimentos até essa data continuam no resultado.
        // Sem $asOf não se filtra aqui: as transações futuras contam-se, mas não entram no saldo.
        $dateFilter = null === $asOf ? '' : 'AND t.transaction_date <= :asOf';

        /** @var list<array{id: string, currency: string, balance: numeric-string, transactions: int|numeric-string, last_transaction: ?string}> $rows */
        $rows = $this->conn->fetchAllAssociative(<<<SQL
            SELECT a.id, a.currency,
                   -- antes da abertura a conta ainda não existia, por isso não tinha saldo
                   CASE WHEN a.opening_date <= :asOf THEN a.opening_balance ELSE 0 END
                   + COALESCE(SUM(CASE WHEN t.type IN ('INCOME', 'TRANSFER_IN') THEN t.amount
                                       WHEN t.type IN ('EXPENSE', 'TRANSFER_OUT') THEN -t.amount END)
                              FILTER (WHERE t.transaction_date <= :asOf), 0) AS balance,
                   COUNT(t.id) AS transactions,
                   MAX(t.transaction_date) FILTER (WHERE t.transaction_date <= :asOf) AS last_transaction
            FROM account a
            LEFT JOIN transaction t ON t.account_id = a.id {$dateFilter}
            WHERE a.user_id = :userId {$accountFilter}
            GROUP BY a.id, a.currency, a.opening_balance, a.opening_date
            SQL, $params);

        $summaries = [];
        foreach ($rows as $row) {
            // "1234.5600" → 1234.56 na escala da moeda
            $summaries[$row['id']] = new AccountSummary(Money::of($row['balance'], $row['currency']), (int) $row['transactions'], $row['last_transaction']);
        }

        return $summaries;
    }
}
