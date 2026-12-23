<?php

declare(strict_types=1);

namespace App\Tests\Export\UI\Http;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

final class ExportTest extends LedgerTestCase
{
    private function verifiedUser(): User
    {
        $user = $this->createUser();
        $user->markEmailVerified(new \DateTimeImmutable());
        self::getContainer()->get(UserRepository::class)->save($user);

        return $user;
    }

    /** @return array<string, string> file name => content */
    private static function unzip(KernelBrowser $client): array
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'zip');
        file_put_contents($path, (string) $client->getResponse()->getContent());
        $zip = new \ZipArchive();
        self::assertTrue($zip->open($path));
        $files = [];
        for ($i = 0; $i < $zip->numFiles; ++$i) {
            $name = (string) $zip->getNameIndex($i);
            $files[$name] = (string) $zip->getFromName($name);
        }
        $zip->close();
        unlink($path);

        return $files;
    }

    public function testFormulaInDescriptionIsNeutralisedInCsv(): void
    {
        $client = static::createClient();
        $user = $this->verifiedUser();
        $accountId = $this->createAccount($client, $user, ['name' => '@Conta']);
        $this->createExpense($client, $user, $accountId, $this->createCategory($client, $user, 'Casa'),
            ['description' => '=HYPERLINK("http://x","clica")', 'amount' => '12.30']);

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export?format=csv');

        self::assertResponseIsSuccessful();
        self::assertResponseHeaderSame('Content-Type', 'application/zip');
        self::assertMatchesRegularExpression('/^attachment; filename="financeflow-export-\d{4}-\d{2}-\d{2}\.zip"$/', (string) $client->getResponse()->headers->get('Content-Disposition'));
        $files = self::unzip($client);
        self::assertSame(['accounts.csv', 'categories.csv', 'transactions.csv', 'budgets.csv', 'savings_goals.csv', 'goal_contributions.csv', 'transfers.csv', 'recurrence_rules.csv'], array_keys($files));

        $transactions = $files['transactions.csv'];
        self::assertStringStartsWith("\xEF\xBB\xBF".'id;account_id;category_id;type;amount;currency;transaction_date;description;status', $transactions);
        self::assertStringContainsString(';"\'=HYPERLINK(""http://x"",""clica"")";', $transactions);
        self::assertStringNotContainsString(';=HYPERLINK', $transactions);
        self::assertStringContainsString(';EXPENSE;12.30;EUR;2026-03-01;', $transactions, 'generated values are not changed');
        self::assertStringContainsString(";'@Conta;", $files['accounts.csv']);
        self::assertSame("\xEF\xBB\xBF", $files['budgets.csv'], 'an empty table is an empty file');
    }

    public function testTextIsNeutralisedButGeneratedValuesAreNot(): void
    {
        $client = static::createClient();
        $user = $this->verifiedUser();
        $this->createAccount($client, $user, ['name' => '-Conta', 'openingBalance' => '-100.00']);
        $this->createCategory($client, $user, '@Lazer');

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export?format=csv');

        $files = self::unzip($client);
        self::assertStringContainsString(";'-Conta;CHECKING;EUR;-100.00;", $files['accounts.csv'], 'the negative opening balance is a number');
        self::assertStringContainsString(";'@Lazer;EXPENSE;", $files['categories.csv']);
    }

    public function testJsonHasOnlyTheUsersData(): void
    {
        $client = static::createClient();
        $other = $this->verifiedUser();
        $this->createAccount($client, $other, ['name' => 'Conta de outra pessoa']);
        $user = $this->verifiedUser();
        $this->createAccount($client, $user, ['name' => 'Conta à ordem', 'openingBalance' => '100.5']);
        $this->createCategory($client, $user, 'Supermercado');

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export');

        self::assertResponseIsSuccessful();
        self::assertMatchesRegularExpression('/^attachment; filename="financeflow-export-\d{4}-\d{2}-\d{2}\.json"$/', (string) $client->getResponse()->headers->get('Content-Disposition'));
        $content = (string) $client->getResponse()->getContent();
        self::assertStringNotContainsString('Conta de outra pessoa', $content);
        self::assertStringNotContainsString('password', $content);
        $data = self::json($client);
        self::assertSame(['exportedAt', 'accounts', 'categories', 'transactions', 'budgets', 'savings_goals', 'goal_contributions', 'transfers', 'recurrence_rules'], array_keys($data));
        $accounts = (array) $data['accounts'];
        self::assertCount(1, $accounts);
        $account = (array) $accounts[0];
        self::assertSame(['Conta à ordem', '100.50', false], [$account['name'], $account['opening_balance'], $account['archived']]);
        self::assertSame(['Supermercado'], array_column((array) $data['categories'], 'name'));

        $changes = self::getContainer()->get(Connection::class)->fetchOne(
            "SELECT changes FROM audit_event WHERE action = 'user.exported' AND user_id = ?", [$user->getId()->toRfc4122()]);
        self::assertIsString($changes);
        self::assertSame(['format' => 'json'], json_decode($changes, true));
    }

    public function testInvalidRequests(): void
    {
        $client = static::createClient();
        $user = $this->verifiedUser();

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export?format=xml');
        self::assertProblem($client, 422, 'format must be "json" or "csv".');

        $this->requestAs($client, $this->createUser(), 'POST', '/api/v1/me/export');
        self::assertProblem($client, 403, 'Verify your email first.');
        self::assertSame('EMAIL_NOT_VERIFIED', self::json($client)['code']);

        $client->loginUser($user, 'api');
        $client->request('POST', '/api/v1/me/export');
        self::assertProblem($client, 403, 'Invalid CSRF token.');

        $client->getCookieJar()->clear();
        $client->request('POST', '/api/v1/me/export');
        self::assertResponseStatusCodeSame(403, 'no session: the CSRF check runs first');
    }

    public function testTooManyExportsReturn429(): void
    {
        $client = static::createClient();
        $user = $this->verifiedUser();
        $factory = self::getContainer()->get('limiter.data_export');
        self::assertTrue($factory->create($user->getId()->toRfc4122())->consume(5)->isAccepted());

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export');

        self::assertResponseStatusCodeSame(429);
        self::assertGreaterThan(0, (int) $client->getResponse()->headers->get('Retry-After'));
    }

    /** A exportação serve para levar tudo: não pode deixar de fora recorrências, contribuições nem os dados do banco. */
    public function testExportsEveryFinancialRecord(): void
    {
        $client = static::createClient();
        $user = $this->verifiedUser();
        $main = $this->createAccount($client, $user, ['name' => 'Ordem', 'institution' => '=CGD', 'iban' => 'PT50000201231234567890154']);
        $savings = $this->createAccount($client, $user, ['name' => 'Poupança']);
        $category = $this->createCategory($client, $user, 'Casa');
        $transfer = $this->createTransfer($client, $user, $main, $savings);
        $this->requestAs($client, $user, 'POST', '/api/v1/recurrence-rules', [
            'accountId' => $main, 'categoryId' => $category, 'type' => 'EXPENSE', 'amount' => '650.00',
            'description' => '=Renda', 'frequency' => 'MONTHLY', 'intervalCount' => 1, 'startDate' => '2027-01-31',
        ]);
        self::assertResponseStatusCodeSame(201);
        $this->requestAs($client, $user, 'POST', '/api/v1/savings-goals', ['name' => 'Férias', 'targetAmount' => '100.00']);
        $goal = self::json($client)['id'];
        self::assertIsString($goal);
        $this->requestAs($client, $user, 'POST', "/api/v1/savings-goals/$goal/contributions",
            ['accountId' => $savings, 'amount' => '25', 'date' => '2026-12-10', 'note' => '=nota']);
        self::assertResponseStatusCodeSame(201);

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export');
        $data = self::json($client);
        $first = static function (string $table) use ($data): array {
            $rows = $data[$table] ?? null;
            self::assertIsArray($rows, $table);
            self::assertIsArray($rows[0] ?? null, $table);

            return $rows[0];
        };
        self::assertSame(['=CGD', 'PT50000201231234567890154'], [$first('accounts')['institution'], $first('accounts')['iban']]);
        self::assertArrayHasKey('card_last_digits', $first('accounts'));
        self::assertSame([$transfer, '100.00', $main, $savings],
            [$first('transfers')['id'], $first('transfers')['amount'], $first('transfers')['from_account_id'], $first('transfers')['to_account_id']]);
        self::assertSame(['=Renda', '650.00', 'MONTHLY'],
            [$first('recurrence_rules')['description'], $first('recurrence_rules')['amount'], $first('recurrence_rules')['frequency']]);
        self::assertSame([$goal, $savings, '25.00', '=nota'], [$first('goal_contributions')['goal_id'], $first('goal_contributions')['account_id'],
            $first('goal_contributions')['amount'], $first('goal_contributions')['note']]);

        $this->requestAs($client, $user, 'POST', '/api/v1/me/export?format=csv');
        $files = self::unzip($client);
        self::assertStringContainsString("'=CGD", $files['accounts.csv']);
        self::assertStringContainsString("'=Renda", $files['recurrence_rules.csv']);
        self::assertStringContainsString("'=nota", $files['goal_contributions.csv']);
    }
}
