<?php

declare(strict_types=1);

namespace App\Tests\Ledger\Recurrence;

use App\Audit\Domain\AuditEvent;
use App\Identity\Application\UserClock;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Ledger\Application\Recurrence\RecurringTransactionGenerator;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\CategoryKind;
use App\Ledger\Domain\Recurrence\Frequency;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\TransactionType;
use App\Ledger\Infrastructure\RecurrenceRuleRepository;
use App\Tests\Ledger\UI\Http\LedgerTestCase;
use Brick\Money\Money;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\Clock\Test\ClockSensitiveTrait;
use Symfony\Component\Uid\Uuid;

/** As regras criam-se com o domínio; tudo corre na ligação do dama, por isso o rollback limpa no fim. */
final class RecurringTransactionGeneratorTest extends LedgerTestCase
{
    use ClockSensitiveTrait;

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = static::createClient();
    }

    private static function em(): EntityManagerInterface
    {
        return self::getContainer()->get(EntityManagerInterface::class);
    }

    private static function generate(): int
    {
        return self::getContainer()->get(RecurringTransactionGenerator::class)->run();
    }

    private function user(string $timezone = 'Europe/Lisbon'): User
    {
        $user = new User('gen-'.bin2hex(random_bytes(4)).'@example.test', $timezone, 'pt-PT', 'EUR');
        $user->setPasswordHash('irrelevant');
        self::getContainer()->get(UserRepository::class)->save($user);

        return $user;
    }

    private function rule(User $user, Frequency $frequency, string $start, ?int $dayOfMonth = null, ?string $end = null, ?Account $account = null): RecurrenceRule
    {
        $account ??= new Account($user, 'Conta', AccountType::CHECKING, Money::of('0', 'EUR'), new \DateTimeImmutable('2026-01-01'));
        $category = new Category($user, 'Casa', CategoryKind::EXPENSE);
        $rule = new RecurrenceRule($user, $account, $category, TransactionType::EXPENSE, Money::of('650.00', 'EUR'), 'Renda',
            $frequency, 1, $dayOfMonth, new \DateTimeImmutable($start), null === $end ? null : new \DateTimeImmutable($end), new OccurrenceCalculator());
        foreach ([$account, $category, $rule] as $entity) {
            self::em()->persist($entity);
        }
        self::em()->flush();

        return $rule;
    }

    /** A regra relida da BD: o gerador faz clear() ao EntityManager no fim. */
    private static function reload(Uuid $id): RecurrenceRule
    {
        $rule = self::getContainer()->get(RecurrenceRuleRepository::class)->find($id);
        self::assertNotNull($rule);

        return $rule;
    }

    /** @return list<string> as datas das transações geradas pela regra */
    private static function occurrences(Uuid $ruleId): array
    {
        /** @var list<string> $dates */
        $dates = self::getContainer()->get(Connection::class)->fetchFirstColumn(
            'SELECT transaction_date::text FROM transaction WHERE recurrence_rule_id = ? AND occurrence_date = transaction_date ORDER BY 1',
            [$ruleId->toRfc4122()],
        );

        return $dates;
    }

    public function testRunningTwiceDoesNotDuplicate(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $rule = $this->rule($this->user(), Frequency::MONTHLY, '2027-01-31', 31);

        self::assertSame(3, self::generate());
        self::assertSame(0, self::generate());

        self::assertSame(['2027-01-31', '2027-02-28', '2027-03-31'], self::occurrences($rule->getId()));
        $rule = self::reload($rule->getId());
        self::assertSame(['ACTIVE', '2027-04-30'], [$rule->getStatus()->value, $rule->getNextOccurrenceDate()?->format('Y-m-d')]);
    }

    public function testTheGeneratedTransactionIsAnOrdinaryExpense(): void
    {
        self::mockTime('2027-01-31 10:00:00 UTC');
        $user = $this->user();
        $rule = $this->rule($user, Frequency::MONTHLY, '2027-01-31', 31);
        self::generate();

        $row = self::getContainer()->get(Connection::class)->fetchAssociative(
            'SELECT id, user_id, account_id, category_id, type, amount::numeric(19, 2)::text AS amount, currency, description, status FROM transaction WHERE recurrence_rule_id = ?',
            [$rule->getId()->toRfc4122()],
        );
        self::assertIsArray($row);
        self::assertSame([
            $user->getId()->toRfc4122(), $rule->getAccount()->getId()->toRfc4122(), $rule->getCategory()->getId()->toRfc4122(),
            'EXPENSE', '650.00', 'EUR', 'Renda', 'CONFIRMED',
        ], [$row['user_id'], $row['account_id'], $row['category_id'], $row['type'], $row['amount'], $row['currency'], $row['description'], $row['status']]);

        // na API, distingue-se das transações manuais
        self::assertIsString($row['id']);
        $this->requestAs($this->client, $user, 'GET', '/api/v1/transactions/'.$row['id']);
        self::assertResponseIsSuccessful();
        self::assertSame(['2027-01-31', 'RECURRING'], [self::json($this->client)['date'], self::json($this->client)['origin']]);
    }

    public function testAtMostTwelvePerRuleAndRun(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $rule = $this->rule($this->user(), Frequency::DAILY, '2027-03-27');   // 20 ocorrências até hoje

        self::assertSame(RecurringTransactionGenerator::MAX_PER_RULE_PER_RUN, self::generate());
        self::assertSame('2027-04-08', self::reload($rule->getId())->getNextOccurrenceDate()?->format('Y-m-d'));
        self::assertSame(8, self::generate());
        self::assertSame(0, self::generate());

        self::assertCount(20, self::occurrences($rule->getId()));
        self::assertSame('2027-04-16', self::reload($rule->getId())->getNextOccurrenceDate()?->format('Y-m-d'));
    }

    public function testARuleAfterItsEndDateEnds(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $rule = $this->rule($this->user(), Frequency::MONTHLY, '2027-01-01', 1, '2027-02-15');

        self::assertSame(2, self::generate());

        self::assertSame(['2027-01-01', '2027-02-01'], self::occurrences($rule->getId()));
        $rule = self::reload($rule->getId());
        self::assertSame(['ENDED', null], [$rule->getStatus()->value, $rule->getNextOccurrenceDate()]);
    }

    public function testPauseAndResumeDoNotGenerateWhatWasMissed(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $user = $this->user();
        $rule = $this->rule($user, Frequency::DAILY, '2027-04-05');   // 10 dias para trás, ainda não gerados
        $rule->pause();
        $rule->resume(self::getContainer()->get(UserClock::class)->today($user), new OccurrenceCalculator());
        self::em()->flush();

        self::assertSame(1, self::generate());

        self::assertSame(['2027-04-15'], self::occurrences($rule->getId()));
    }

    public function testAPausedRuleIsNotGenerated(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $rule = $this->rule($this->user(), Frequency::DAILY, '2027-04-05');
        $rule->pause();
        self::em()->flush();

        self::assertSame(0, self::generate());
        self::assertSame([], self::occurrences($rule->getId()));
    }

    public function testTodayIsInTheUserTimezone(): void
    {
        // ainda 30 de abril em UTC (e em Los Angeles), já 1 de maio em Auckland
        self::mockTime('2027-04-30 23:30:00 UTC');
        $auckland = $this->rule($this->user('Pacific/Auckland'), Frequency::MONTHLY, '2027-05-01', 1);
        $losAngeles = $this->rule($this->user('America/Los_Angeles'), Frequency::MONTHLY, '2027-05-01', 1);

        self::assertSame(1, self::generate());

        self::assertSame(['2027-05-01'], self::occurrences($auckland->getId()));
        self::assertSame([], self::occurrences($losAngeles->getId()));
        self::assertSame('2027-05-01', self::reload($losAngeles->getId())->getNextOccurrenceDate()?->format('Y-m-d'));
    }

    public function testAnArchivedAccountPausesTheRule(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $user = $this->user();
        $rule = $this->rule($user, Frequency::MONTHLY, '2027-01-31', 31);
        $rule->getAccount()->archive();
        self::em()->flush();

        self::assertSame(0, self::generate());

        self::assertSame([], self::occurrences($rule->getId()));
        $rule = self::reload($rule->getId());
        self::assertSame(['PAUSED', '2027-01-31'], [$rule->getStatus()->value, $rule->getNextOccurrenceDate()?->format('Y-m-d')]);
        $events = self::em()->getRepository(AuditEvent::class)->findBy(['userId' => $user->getId(), 'action' => 'recurrence.paused']);
        self::assertCount(1, $events);
        self::assertSame(['reason' => 'account_archived'], $events[0]->getChanges());
    }

    /** Uma regra que falha não pode parar as dos outros utilizadores. */
    public function testOneFailingRuleDoesNotStopTheOthers(): void
    {
        self::mockTime('2027-01-31 10:00:00 UTC');
        $broken = $this->rule($this->user(), Frequency::MONTHLY, '2027-01-31', 31);
        $healthy = $this->rule($this->user(), Frequency::MONTHLY, '2027-01-31', 31);
        self::getContainer()->get(Connection::class)->executeStatement(
            "UPDATE app_user SET timezone = '' WHERE id = ?", [$broken->getOwnerId()->toRfc4122()]);
        self::em()->clear();

        self::assertSame(1, self::generate());

        self::assertSame([], self::occurrences($broken->getId()));
        self::assertSame(['2027-01-31'], self::occurrences($healthy->getId()));
    }

    public function testAnArchivedCategoryPausesTheRule(): void
    {
        self::mockTime('2027-04-15 10:00:00 UTC');
        $user = $this->user();
        $rule = $this->rule($user, Frequency::MONTHLY, '2027-01-31', 31);
        $rule->getCategory()->archive();
        self::em()->flush();

        self::assertSame(0, self::generate());

        self::assertSame([], self::occurrences($rule->getId()));
        self::assertSame('PAUSED', self::reload($rule->getId())->getStatus()->value);
        $events = self::em()->getRepository(AuditEvent::class)->findBy(['userId' => $user->getId(), 'action' => 'recurrence.paused']);
        self::assertCount(1, $events);
        self::assertSame(['reason' => 'category_archived'], $events[0]->getChanges());
    }
}
