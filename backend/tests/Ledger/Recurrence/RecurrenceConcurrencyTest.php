<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Recurrence;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Recurrence\Frequency;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\TransactionType;
use Brick\Money\Money;
use DAMA\DoctrineTestBundle\PHPUnit\SkipDatabaseRollback;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Process\Process;

/**
 * Vários workers em simultâneo sobre a mesma regra: nunca duplicam ocorrências.
 *
 * Os workers são processos à parte (app:recurrence:run-once), cada um com a sua ligação, e só veem
 * dados com commit. Por isso o rollback do dama fica desligado nesta classe: o teste faz commit
 * dos dados e apaga-os no tearDown.
 */
#[Group('concurrency')]
#[SkipDatabaseRollback]
final class RecurrenceConcurrencyTest extends KernelTestCase
{
    private const int WORKERS = 4;

    private Connection $conn;
    private ?string $userId = null;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->conn = self::getContainer()->get(Connection::class);
        /** @var array{dbname?: string} $params */
        $params = $this->conn->getParams();
        // os DELETE do tearDown nunca podem correr fora da base de dados de teste
        self::assertStringEndsWith('_test', $params['dbname'] ?? '');
    }

    protected function tearDown(): void
    {
        if (null !== $this->userId) {
            // por ordem das FKs
            foreach (['transaction', 'recurrence_rule', 'account', 'category', 'audit_event'] as $table) {
                $this->conn->executeStatement("DELETE FROM $table WHERE user_id = ?", [$this->userId]);
            }
            $this->conn->executeStatement('DELETE FROM app_user WHERE id = ?', [$this->userId]);
        }
        parent::tearDown();
    }

    public function testConcurrentWorkersCreateEachOccurrenceOnce(): void
    {
        $ruleId = $this->createEndedMonthlyRuleWithThreeDueOccurrences();

        $workers = [];
        for ($i = 0; $i < self::WORKERS; ++$i) {
            $workers[$i] = new Process(['php', 'bin/console', 'app:recurrence:run-once', '--env=test'], self::$kernel?->getProjectDir());
            $workers[$i]->start();
        }
        $created = 0;
        foreach ($workers as $worker) {
            $worker->wait();
            self::assertTrue($worker->isSuccessful(), $worker->getErrorOutput().$worker->getOutput());
            self::assertSame(1, preg_match('/Created (\d+) transaction/', $worker->getOutput(), $m), $worker->getOutput());
            $created += (int) $m[1];
        }

        // 3 devidas: exatamente 3, seja qual for a ordem dos workers
        self::assertSame(3, $created);
        self::assertSame(3, $this->conn->fetchOne('SELECT COUNT(*) FROM transaction WHERE recurrence_rule_id = ?', [$ruleId]));
        self::assertSame(3, $this->conn->fetchOne('SELECT COUNT(DISTINCT occurrence_date) FROM transaction WHERE recurrence_rule_id = ?', [$ruleId]));
        self::assertSame(['ENDED', null], array_values((array) $this->conn->fetchAssociative(
            'SELECT status, next_occurrence_date FROM recurrence_rule WHERE id = ?', [$ruleId])));
    }

    /**
     * Mensal ao dia 1, do dia 1 de há 3 meses até ao fim do mês passado, num utilizador em UTC: o número
     * de ocorrências devidas é sempre 3, seja qual for o dia em que o teste corre (os workers usam o relógio real).
     *
     * @return string o id da regra
     */
    private function createEndedMonthlyRuleWithThreeDueOccurrences(): string
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $today = new \DateTimeImmutable('today', new \DateTimeZone('UTC'));

        $user = new User('concurrency-'.bin2hex(random_bytes(4)).'@example.test', 'UTC', 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');
        $account = new Account($user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), $today->modify('first day of -3 months'));
        $category = new Category($user, 'Casa', CategoryKind::EXPENSE);
        $rule = new RecurrenceRule($user, $account, $category, TransactionType::EXPENSE, Money::of('650.00', 'EUR'), 'Renda',
            Frequency::MONTHLY, 1, 1, $today->modify('first day of -3 months'), $today->modify('last day of previous month'), new OccurrenceCalculator());
        foreach ([$user, $account, $category, $rule] as $entity) {
            $em->persist($entity);
        }
        $em->flush();   // sem o dama, é um commit real: os workers veem os dados
        $this->userId = $user->getId()->toRfc4122();

        return $rule->getId()->toRfc4122();
    }
}
