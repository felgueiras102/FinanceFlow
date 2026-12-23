<?php

declare(strict_types=1);

namespace App\Export\Application;

use App\Identity\Domain\User;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;

/**
 * All the financial data of one user, for POST /me/export. Every query filters by user_id.
 * Password hashes, sessions, tokens and audit events are not exported.
 */
final readonly class UserDataExporter
{
    // free text typed by the user: the only cells that can contain a formula
    private const array FREE_TEXT = ['name', 'description', 'institution', 'note'];
    // amount column => currency column of the same row
    private const array MONEY = [
        'opening_balance' => 'currency', 'credit_limit' => 'currency', 'amount' => 'currency',
        'limit_amount' => 'currency', 'target_amount' => 'currency',
    ];

    public function __construct(private Connection $conn)
    {
    }

    /** @return array{accounts: list<array<string, mixed>>, categories: list<array<string, mixed>>, transactions: list<array<string, mixed>>, budgets: list<array<string, mixed>>, savings_goals: list<array<string, mixed>>, goal_contributions: list<array<string, mixed>>, transfers: list<array<string, mixed>>, recurrence_rules: list<array<string, mixed>>} */
    public function collect(User $user): array
    {
        $u = [$user->getId()->toRfc4122()];

        return [
            'accounts' => $this->rows('SELECT id, name, type, currency, opening_balance, opening_date, credit_limit, institution, iban, card_last_digits, archived, created_at FROM account WHERE user_id = ? ORDER BY name, id', $u),
            'categories' => $this->rows('SELECT id, name, kind, parent_id, archived FROM category WHERE user_id = ? ORDER BY kind, name, id', $u),
            'transactions' => $this->rows('SELECT id, account_id, category_id, type, amount, currency, transaction_date, description, status, reversal_of_id, transfer_id, created_at FROM transaction WHERE user_id = ? ORDER BY transaction_date, created_at, id', $u),
            'budgets' => $this->rows('SELECT id, category_id, period_start, limit_amount, currency FROM budget WHERE user_id = ? ORDER BY period_start, id', $u),
            'savings_goals' => $this->rows('SELECT id, name, target_amount, currency, target_date, status, created_at FROM savings_goal WHERE user_id = ? ORDER BY name, id', $u),
            'goal_contributions' => $this->rows('SELECT c.id, c.goal_id, c.account_id, c.amount, g.currency, c.contributed_at, c.note, c.created_at FROM goal_contribution c JOIN savings_goal g ON g.id = c.goal_id WHERE g.user_id = ? ORDER BY c.contributed_at, c.id', $u),
            'transfers' => $this->rows('SELECT id, from_account_id, to_account_id, amount, currency, transfer_date, description, status, reversal_of_id, created_at FROM transfer WHERE user_id = ? ORDER BY transfer_date, id', $u),
            'recurrence_rules' => $this->rows('SELECT id, account_id, category_id, type, amount, currency, description, frequency, interval_count, day_of_month, start_date, end_date, next_occurrence_date, status, created_at FROM recurrence_rule WHERE user_id = ? ORDER BY start_date, id', $u),
        ];
    }

    /**
     * One CSV per table, in a ZIP file. The CSVs use ";" and a UTF-8 BOM, which is what Excel in
     * Portugal opens without changing the accents.
     *
     * @param array<string, list<array<string, mixed>>> $data
     *
     * @return string the bytes of the ZIP file
     */
    public function toZip(array $data): string
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'ff-export-');
        try {
            $zip = new \ZipArchive();
            if (true !== $zip->open($path, \ZipArchive::OVERWRITE)) {
                throw new \RuntimeException('Could not create the export file.');
            }
            foreach ($data as $name => $rows) {
                $zip->addFromString($name.'.csv', $this->csv($rows));
            }
            $zip->close();

            return (string) file_get_contents($path);
        } finally {
            // the file has personal data: never leave it in the temporary folder
            @unlink($path);
        }
    }

    /** @param list<array<string, mixed>> $rows */
    private function csv(array $rows): string
    {
        $out = fopen('php://temp', 'w+');
        if (false === $out) {
            throw new \RuntimeException('Could not create the export file.');
        }
        fwrite($out, "\xEF\xBB\xBF");
        if ([] !== $rows) {
            fputcsv($out, array_keys($rows[0]), ';', '"', '');
            foreach ($rows as $row) {
                $cells = [];
                foreach ($row as $key => $value) {
                    $cells[] = self::cell($key, $value);
                }
                fputcsv($out, $cells, ';', '"', '');
            }
        }
        rewind($out);
        $csv = (string) stream_get_contents($out);
        fclose($out);

        return $csv;
    }

    private static function cell(string $key, mixed $value): string
    {
        return match (true) {
            null === $value => '',
            \is_bool($value) => $value ? 'true' : 'false',
            \in_array($key, self::FREE_TEXT, true) => CsvSafe::cell(\is_scalar($value) ? (string) $value : ''),
            // values generated by the application (amounts, dates, ids, enums) are written as they are
            default => \is_scalar($value) ? (string) $value : '',
        };
    }

    /**
     * @param list<string> $params
     *
     * @return list<array<string, mixed>>
     */
    private function rows(string $sql, array $params): array
    {
        $rows = $this->conn->fetchAllAssociative($sql, $params);
        foreach ($rows as $i => $row) {
            foreach (self::MONEY as $amount => $currency) {
                if (isset($row[$amount], $row[$currency]) && \is_string($row[$amount]) && \is_string($row[$currency])) {
                    // "12.5000" => "12.50": the scale of the currency
                    $rows[$i][$amount] = (string) Money::of($row[$amount], $row[$currency])->getAmount();
                }
            }
        }

        return $rows;
    }
}
