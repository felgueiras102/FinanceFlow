<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Integration;

use App\Identity\Domain\User;
use App\Ledger\Application\Transaction\CreateTransactionInput;
use App\Ledger\Application\Transaction\RecordTransaction;
use App\Ledger\Application\Transaction\ReverseTransaction;
use App\Ledger\Application\Transfer\CreateTransfer;
use App\Ledger\Application\Transfer\CreateTransferInput;
use App\Ledger\Application\Transfer\ReverseTransfer;
use App\Ledger\Application\Transfer\UpdateTransfer;
use App\Ledger\Application\Transfer\UpdateTransferInput;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Transfer;
use App\Ledger\Infrastructure\AccountBalances;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Uuid;

/**
 * Consistência contabilística contra o PostgreSQL real, através dos casos de uso (sem HTTP).
 * O dama/doctrine-test-bundle reverte cada teste no fim.
 */
final class TransferBalanceIntegrationTest extends KernelTestCase
{
    private EntityManagerInterface $em;
    private AccountBalances $balances;
    private User $user;
    private Category $income;
    private Category $expense;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->balances = self::getContainer()->get(AccountBalances::class);

        $this->user = new User('ledger-'.bin2hex(random_bytes(4)).'@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $this->user->setPasswordHash('not-used-in-tests');
        $this->income = new Category($this->user, 'Salário', CategoryKind::INCOME);
        $this->expense = new Category($this->user, 'Casa', CategoryKind::EXPENSE);
        $this->em->persist($this->user);
        $this->em->persist($this->income);
        $this->em->persist($this->expense);
        $this->em->flush();
    }

    private function account(string $openingBalance): Account
    {
        $account = new Account($this->user, 'Conta '.bin2hex(random_bytes(2)), AccountType::CHECKING,
            Money::of($openingBalance, 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $this->em->persist($account);
        $this->em->flush();

        return $account;
    }

    private function transfer(Account $from, Account $to, string $amount, string $date = '2026-01-10'): Transfer
    {
        return self::getContainer()->get(CreateTransfer::class)(
            $this->user, new CreateTransferInput((string) $from->getId(), (string) $to->getId(), $amount, $date, 'Teste'));
    }

    private function reverseTransfer(Transfer $transfer): Transfer
    {
        return self::getContainer()->get(ReverseTransfer::class)($this->user, $transfer->getId());
    }

    private function record(string $type, Account $account, string $amount, string $date = '2026-01-05'): Uuid
    {
        $category = 'INCOME' === $type ? $this->income : $this->expense;

        return self::getContainer()->get(RecordTransaction::class)($this->user, new CreateTransactionInput(
            $type, (string) $account->getId(), (string) $category->getId(), $amount, $date))->getId();
    }

    private function amountOf(Account $account, ?string $asOf = null): string
    {
        return (string) $this->balances->for($account, null === $asOf ? null : new \DateTimeImmutable($asOf))->getAmount();
    }

    /** Cálculo independente do AccountBalances: abertura + Σ das linhas, feito em PHP. */
    private function reconciled(Account $account, ?string $asOf = null): Money
    {
        $sql = 'SELECT type, amount::text FROM transaction WHERE account_id = ?'.(null === $asOf ? '' : ' AND transaction_date <= ?');
        $params = null === $asOf ? [$account->getId()->toRfc4122()] : [$account->getId()->toRfc4122(), $asOf];
        $expected = $account->getOpeningBalance();
        foreach (self::getContainer()->get(Connection::class)->fetchAllNumeric($sql, $params) as [$type, $amount]) {
            self::assertIsString($amount);
            $movement = Money::of($amount, 'EUR');
            $expected = \in_array($type, ['INCOME', 'TRANSFER_IN'], true) ? $expected->plus($movement) : $expected->minus($movement);
        }

        return $expected;
    }

    public function testTransfersAndReversalsDoNotChangeTheTotal(): void
    {
        $a = $this->account('1000.00');
        $b = $this->account('0.00');
        $c = $this->account('50.00');
        $before = $this->balances->totalFor($this->user);

        $t1 = $this->transfer($a, $b, '250.00');
        $this->transfer($b, $c, '100.00', '2026-01-11');
        $t3 = $this->transfer($c, $a, '20.00', '2026-01-12');
        self::assertTrue($before->isEqualTo($this->balances->totalFor($this->user)));

        self::getContainer()->get(UpdateTransfer::class)($this->user, $t3->getId(), new UpdateTransferInput(amount: '35.50'));
        $this->reverseTransfer($t1);

        self::assertTrue($before->isEqualTo($this->balances->totalFor($this->user)));
        self::assertSame('1035.50', $this->amountOf($a));   // 1000 − 250 + 35,50 + 250 (estorno)
        self::assertSame('-100.00', $this->amountOf($b));   // 0 + 250 − 100 − 250
        self::assertSame('114.50', $this->amountOf($c));    // 50 + 100 − 35,50
        self::assertSame('1050.00', (string) $this->balances->totalFor($this->user)->getAmount());
    }

    public function testComputedBalanceMatchesOpeningPlusMovements(): void
    {
        $a = $this->account('1000.00');
        $b = $this->account('-250.50');
        $this->record('INCOME', $a, '1500.00', '2026-01-02');
        $rent = $this->record('EXPENSE', $a, '650.00', '2026-01-03');
        $this->record('EXPENSE', $b, '42.37', '2026-01-04');
        $this->transfer($a, $b, '300.00', '2026-01-05');
        $savings = $this->transfer($b, $a, '12.10', '2026-01-06');
        self::getContainer()->get(ReverseTransaction::class)($this->user, $rent);
        $this->reverseTransfer($savings);

        foreach ([$a, $b] as $account) {
            self::assertTrue($this->reconciled($account)->isEqualTo($this->balances->for($account)), $account->getName());
            foreach (['2026-01-01', '2026-01-03', '2026-01-05', '2026-01-06'] as $date) {
                self::assertTrue(
                    $this->reconciled($account, $date)->isEqualTo($this->balances->for($account, new \DateTimeImmutable($date))),
                    "{$account->getName()} em $date",
                );
            }
        }
        self::assertSame('2200.00', $this->amountOf($a));   // 1000 + 1500 − 650 − 300 + 12,10 + 650 − 12,10
        self::assertSame('7.13', $this->amountOf($b));      // −250,50 − 42,37 + 300 − 12,10 + 12,10
    }

    /**
     * Uma sequência longa e variada (mas sempre a mesma, pela semente fixa). Depois de cada passo:
     * - cada saldo é igual à abertura mais os movimentos;
     * - o total só muda com rendimentos e despesas, nunca com transferências ou estornos de transferências.
     */
    public function testInvariantsHoldThroughARandomSequenceOfOperations(): void
    {
        $random = new \Random\Randomizer(new \Random\Engine\Mt19937(37));
        $accounts = [$this->account('500.00'), $this->account('0.00'), $this->account('-75.25'), $this->account('1234.56')];
        $expectedTotal = $this->balances->totalFor($this->user);
        $transfers = [];
        /** @var list<array{Uuid, Money}> $records rendimentos e despesas, com o efeito de cada um no total */
        $records = [];

        for ($step = 0; $step < 40; ++$step) {
            $amount = \sprintf('%d.%02d', $random->getInt(1, 400), $random->getInt(0, 99));
            $date = \sprintf('2026-02-%02d', $random->getInt(1, 28));
            // pickArrayKeys mantém a ordem das chaves: baralhar para haver transferências nos dois sentidos
            [$i, $j] = $random->shuffleArray($random->pickArrayKeys($accounts, 2));
            $operation = $random->getInt(0, 9);

            if ($operation <= 4) {
                $transfers[] = $this->transfer($accounts[$i], $accounts[$j], $amount, $date);
            } elseif ($operation <= 6) {
                $type = 6 === $operation ? 'INCOME' : 'EXPENSE';
                $effect = 'INCOME' === $type ? Money::of($amount, 'EUR') : Money::of($amount, 'EUR')->negated();
                $records[] = [$this->record($type, $accounts[$i], $amount, $date), $effect];
                $expectedTotal = $expectedTotal->plus($effect);
            } elseif (8 === $operation && [] !== $records) {
                [$id, $effect] = $records[$random->getInt(0, \count($records) - 1)];
                if ('CONFIRMED' === $this->statusOf('transaction', $id)) {
                    self::getContainer()->get(ReverseTransaction::class)($this->user, $id);
                    $expectedTotal = $expectedTotal->minus($effect);
                }
            } elseif ([] !== $transfers) {
                $transfer = $transfers[$random->getInt(0, \count($transfers) - 1)];
                if ('CONFIRMED' === $this->statusOf('transfer', $transfer->getId()) && null === $transfer->getReversalOf()) {
                    $this->reverseTransfer($transfer);
                }
            }

            self::assertTrue($expectedTotal->isEqualTo($this->balances->totalFor($this->user)), "total no passo $step");
            foreach ($accounts as $account) {
                self::assertTrue($this->reconciled($account)->isEqualTo($this->balances->for($account)), "{$account->getName()} no passo $step");
            }
        }

        // cada transferência tem exatamente duas pernas, uma de cada tipo
        self::assertSame([], self::getContainer()->get(Connection::class)->fetchFirstColumn(
            "SELECT tr.id FROM transfer tr LEFT JOIN transaction t ON t.transfer_id = tr.id WHERE tr.user_id = ?
             GROUP BY tr.id HAVING COUNT(*) FILTER (WHERE t.type = 'TRANSFER_OUT') <> 1 OR COUNT(*) FILTER (WHERE t.type = 'TRANSFER_IN') <> 1",
            [$this->user->getId()->toRfc4122()]));
    }

    private function statusOf(string $table, Uuid $id): mixed
    {
        // a tabela é sempre um literal do próprio teste
        return self::getContainer()->get(Connection::class)->fetchOne("SELECT status FROM $table WHERE id = ?", [$id->toRfc4122()]);
    }
}
