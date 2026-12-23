<?php

declare(strict_types=1);

namespace App\Tests\Budgeting\Infrastructure;

use App\Budgeting\Infrastructure\BudgetSpendingQuery;
use App\Identity\Domain\User;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** Os dados criam-se com a API real (transações, estornos, transferências); o resultado lê-se da query. */
final class BudgetSpendingQueryTest extends LedgerTestCase
{
    private KernelBrowser $client;
    private User $alice;
    private string $account;
    private string $casa;
    private string $renda;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->alice = $this->createUser();
        $this->account = $this->createAccount($this->client, $this->alice);
        $this->casa = $this->createCategory($this->client, $this->alice, 'Casa');
        $this->renda = $this->createCategory($this->client, $this->alice, 'Renda', parentId: $this->casa);
    }

    /** @param array<string, string> $overrides */
    private function expense(string $category, string $amount, string $date, array $overrides = []): string
    {
        return $this->createExpense($this->client, $this->alice, $this->account, $category, ['amount' => $amount, 'date' => $date, ...$overrides]);
    }

    /** @return array<string, array<string, string>> */
    private function december(?User $user = null): array
    {
        return self::getContainer()->get(BudgetSpendingQuery::class)->spentByCategory(
            $user ?? $this->alice, new \DateTimeImmutable('2026-12-01'), new \DateTimeImmutable('2026-12-31'),
        );
    }

    private function spent(string $category): ?string
    {
        return $this->december()[$category]['EUR'] ?? null;
    }

    public function testExpenseInTheCategoryCounts(): void
    {
        $this->expense($this->casa, '40.00', '2026-12-05');

        self::assertSame('40.0000', $this->spent($this->casa));
        self::assertNull($this->spent($this->renda));
    }

    public function testParentIncludesSubcategoriesButASubcategoryOnlyItself(): void
    {
        $this->expense($this->casa, '40.00', '2026-12-05');
        $this->expense($this->renda, '60.00', '2026-12-10');
        $this->expense($this->renda, '15.00', '2026-12-11');
        $this->expense($this->createCategory($this->client, $this->alice, 'Água', parentId: $this->casa), '5.00', '2026-12-12');

        self::assertSame('120.0000', $this->spent($this->casa));
        self::assertSame('75.0000', $this->spent($this->renda));
    }

    public function testReversedExpenseAndItsReversalDoNotCount(): void
    {
        $this->expense($this->casa, '40.00', '2026-12-05');
        $reversed = $this->expense($this->casa, '25.00', '2026-12-06');
        $this->requestAs($this->client, $this->alice, 'POST', "/api/v1/transactions/$reversed/reversal");
        self::assertResponseStatusCodeSame(201);

        self::assertSame('40.0000', $this->spent($this->casa));
    }

    public function testOnlyTheMonthCounts(): void
    {
        $this->expense($this->casa, '1.00', '2026-11-30');
        $this->expense($this->casa, '2.00', '2026-12-01');
        $this->expense($this->casa, '3.00', '2026-12-31');
        $this->expense($this->casa, '30.00', '2027-01-01');

        self::assertSame('5.0000', $this->spent($this->casa));
    }

    public function testIncomeAndTransfersDoNotCount(): void
    {
        $salary = $this->createCategory($this->client, $this->alice, 'Salário', 'INCOME');
        $this->expense($salary, '1000.00', '2026-12-05', ['type' => 'INCOME']);
        $this->createTransfer($this->client, $this->alice, $this->account, $this->createAccount($this->client, $this->alice), ['date' => '2026-12-05']);
        $this->expense($this->casa, '10.00', '2026-12-05');

        self::assertSame([$this->casa => ['EUR' => '10.0000']], $this->december());
    }

    public function testExpensesOfAnotherUserDoNotCount(): void
    {
        $bob = $this->createUser();
        $this->createExpense($this->client, $bob, $this->createAccount($this->client, $bob), $this->createCategory($this->client, $bob, 'Casa'), ['amount' => '99.00', 'date' => '2026-12-05']);
        $this->expense($this->casa, '10.00', '2026-12-05');

        self::assertSame([$this->casa => ['EUR' => '10.0000']], $this->december());
    }

    /** As contas usam a moeda base; ela só muda enquanto não há contas, mas a query não mistura moedas. */
    public function testCurrenciesAreKeptApart(): void
    {
        // já com contas e categorias, a API não deixa mudar: é o estado de dados antigos
        self::getContainer()->get(\Doctrine\DBAL\Connection::class)->executeStatement("UPDATE app_user SET base_currency = 'USD' WHERE id = ?", [$this->alice->getId()->toRfc4122()]);
        self::getContainer()->get(\Doctrine\ORM\EntityManagerInterface::class)->clear();
        $alice = self::getContainer()->get(\App\Identity\Domain\UserRepository::class)->findOneByEmail($this->alice->getEmail());
        self::assertNotNull($alice);
        $this->alice = $alice;
        $usd = $this->createAccount($this->client, $this->alice, ['currency' => 'USD']);
        $this->expense($this->casa, '10.00', '2026-12-05');
        $this->createExpense($this->client, $this->alice, $usd, $this->casa, ['amount' => '7.00', 'date' => '2026-12-05']);

        self::assertSame(['EUR' => '10.0000', 'USD' => '7.0000'], $this->december()[$this->casa] ?? null);
    }
}
