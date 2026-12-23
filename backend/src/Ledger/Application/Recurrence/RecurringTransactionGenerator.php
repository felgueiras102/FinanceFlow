<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use App\Identity\Application\UserClock;
use App\Ledger\Domain\Recurrence\OccurrenceCalculator;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Recurrence\RecurrenceStatus;
use App\Ledger\Domain\Recurrence\Schedule;
use App\Ledger\Infrastructure\RecurrenceRuleRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\Persistence\ManagerRegistry;
use Psr\Clock\ClockInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Gera as transações em falta das regras ativas, até hoje no fuso de cada utilizador.
 *
 * Pode correr em vários workers ao mesmo tempo: cada regra é tratada numa transação com a linha
 * bloqueada (FOR UPDATE), e o índice único uniq_tx_rule_occurrence, com ON CONFLICT DO NOTHING,
 * é a garantia final contra duplicados.
 */
final readonly class RecurringTransactionGenerator
{
    /** Por regra e por execução: uma regra muito atrasada recupera nas execuções seguintes. */
    public const int MAX_PER_RULE_PER_RUN = 12;

    public function __construct(
        private RecurrenceRuleRepository $rules,
        private OccurrenceCalculator $calc,
        private UserClock $userClock,
        private ClockInterface $clock,
        private EntityManagerInterface $em,
        private PauseRules $pauseRules,
        private LoggerInterface $logger,
        private ManagerRegistry $registry,
    ) {
    }

    /** @return int o número de transações efetivamente inseridas */
    public function run(): int
    {
        // "Hoje" depende do fuso de cada utilizador. O fuso mais adiantado é UTC+14, por isso
        // "hoje UTC + 1 dia" apanha todos os candidatos; o filtro fino é feito por regra.
        $horizon = Schedule::day($this->clock->now())->modify('+1 day');
        $created = 0;
        foreach ($this->rules->findDueIds($horizon) as $id) {
            try {
                $created += $this->em->wrapInTransaction(fn (): int => $this->generate($id));
            } catch (\Throwable $e) {
                // as regras são de utilizadores diferentes: uma que falha não pode parar as outras
                $this->logger->error('Recurrence rule failed', ['ruleId' => $id->toRfc4122(), 'exception' => $e]);
                $this->registry->resetManager();   // a exceção fechou o EntityManager
            }
        }
        $this->em->clear();   // o worker é um processo longo: não acumular entidades

        return $created;
    }

    private function generate(Uuid $id): int
    {
        // lê a regra com a linha bloqueada: outro worker, ou uma pausa, pode tê-la mudado entretanto
        $rule = $this->em->find(RecurrenceRule::class, $id, LockMode::PESSIMISTIC_WRITE);
        if (null === $rule || RecurrenceStatus::ACTIVE !== $rule->getStatus()) {
            return 0;
        }
        $archived = match (true) {
            $rule->getAccount()->isArchived() => 'account_archived',
            $rule->getCategory()->isArchived() => 'category_archived',
            default => null,
        };
        if (null !== $archived) {
            // arquivar já põe as regras em pausa; isto apanha as que escaparam (ex.: arquivadas antes disso)
            $this->pauseRules->pause($rule, $archived);
            $this->em->flush();
            $this->logger->info('Recurrence rule paused', ['ruleId' => $rule->getId()->toRfc4122(), 'reason' => $archived]);

            return 0;
        }

        return $this->insertUntil($rule, Schedule::day($this->userClock->today($rule->getUser())), self::MAX_PER_RULE_PER_RUN);
    }

    /** Gera já todas as ocorrências de uma só regra até $until, inclusive. Usado pelos dados de demonstração. */
    public function catchUp(RecurrenceRule $rule, \DateTimeImmutable $until): int
    {
        return $this->insertUntil($rule, Schedule::day($until), \PHP_INT_MAX);
    }

    private function insertUntil(RecurrenceRule $rule, \DateTimeImmutable $until, int $max): int
    {
        $next = $rule->getNextOccurrenceDate();
        $created = 0;
        for ($i = 0; null !== $next && $next <= $until && $i < $max; ++$i) {
            $created += $this->insertOccurrence($rule, $next);
            $next = $this->calc->next($rule->schedule(), $next);
        }

        $rule->moveTo($next);   // null: a regra passa a ENDED
        $this->em->flush();

        return $created;
    }

    /**
     * DBAL e não persist(): com ON CONFLICT DO NOTHING um duplicado não lança exceção. Uma
     * UniqueConstraintViolationException fecharia o EntityManager e partiria o resto da execução.
     *
     * @return int 1 se inseriu, 0 se a ocorrência já existia
     */
    private function insertOccurrence(RecurrenceRule $rule, \DateTimeImmutable $date): int
    {
        $amount = $rule->getAmount();

        return (int) $this->em->getConnection()->executeStatement(
            <<<'SQL'
                INSERT INTO transaction (id, user_id, account_id, category_id, recurrence_rule_id, occurrence_date,
                                         type, amount, currency, transaction_date, description, status, created_at)
                VALUES (:id, :user, :account, :category, :rule, :date,
                        :type, :amount, :currency, :date, :description, 'CONFIRMED', :createdAt)
                ON CONFLICT (recurrence_rule_id, occurrence_date) WHERE recurrence_rule_id IS NOT NULL DO NOTHING
                SQL,
            [
                'id' => Uuid::v7()->toRfc4122(),
                'user' => $rule->getOwnerId()->toRfc4122(),
                'account' => $rule->getAccount()->getId()->toRfc4122(),
                'category' => $rule->getCategory()->getId()->toRfc4122(),
                'rule' => $rule->getId()->toRfc4122(),
                'date' => $date->format('Y-m-d'),
                'type' => $rule->getType()->value,
                'amount' => (string) $amount->getAmount(),
                'currency' => $amount->getCurrency()->getCurrencyCode(),
                'description' => $rule->getDescription(),
                'createdAt' => $this->clock->now()->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s'),
            ],
        );
    }
}
