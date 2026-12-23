<?php

declare(strict_types=1);

namespace App\Demo\Application;

use App\Budgeting\Application\CreateBudget;
use App\Budgeting\Application\CreateBudgetInput;
use App\Goals\Application\ContributeInput;
use App\Goals\Application\ContributeToGoal;
use App\Goals\Application\CreateSavingsGoal;
use App\Goals\Application\CreateSavingsGoalInput;
use App\Identity\Application\DeleteUser;
use App\Identity\Domain\Event\UserRegistering;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Ledger\Application\Account\CreateAccount;
use App\Ledger\Application\Account\CreateAccountInput;
use App\Ledger\Application\Recurrence\CreateRecurrenceRule;
use App\Ledger\Application\Recurrence\CreateRecurrenceRuleInput;
use App\Ledger\Application\Recurrence\RecurringTransactionGenerator;
use App\Ledger\Application\Transaction\CreateTransactionInput;
use App\Ledger\Application\Transaction\RecordTransaction;
use App\Ledger\Application\Transfer\CreateTransfer;
use App\Ledger\Application\Transfer\CreateTransferInput;
use App\Ledger\Domain\Account;
use App\Ledger\Infrastructure\CategoryRepository;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Random\Engine\Mt19937;
use Random\Randomizer;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Contracts\EventDispatcher\EventDispatcherInterface;

/**
 * Cria a conta de demonstração com 12 meses de dados fictícios. Passa pelos casos de uso, e não por
 * INSERTs, para os dados cumprirem as mesmas regras que os de uma pessoa.
 *
 * Os valores saem de um gerador com semente fixa: o mesmo último dia dá sempre os mesmos dados.
 */
final readonly class DemoSeeder
{
    // públicas de propósito: estão no README
    public const string EMAIL = 'demo@financeflow.test';
    public const string PASSWORD = 'demo-password-123';
    public const string TIMEZONE = 'Europe/Lisbon';

    private const int RANDOM_SEED = 2026;

    /** Despesas ao acaso: categoria, probabilidade por dia (%), mínimo e máximo em cêntimos, conta, descrições. */
    private const array EXPENSES = [
        ['Supermercado', 28, 1500, 6500, 'checking', ['Pingo Doce', 'Continente', 'Lidl', 'Mercadona', 'Auchan']],
        ['Restaurantes', 16, 800, 3500, 'checking', ['Tasca do Bairro', 'Almoço com colegas', 'Pizzaria', 'Sushi', 'Marisqueira']],
        ['Combustível', 7, 4000, 7000, 'checking', ['Galp', 'BP', 'Repsol']],
        ['Lazer', 10, 500, 3000, 'cash', ['Cinema', 'Livraria', 'Concerto', 'Museu']],
        ['Saúde', 4, 800, 3500, 'checking', ['Farmácia', 'Consulta', 'Análises']],
    ];

    /** Restaurantes costuma passar do limite e Supermercado chegar perto: mostra os três estados dos orçamentos. */
    private const array BUDGETS = [
        'Supermercado' => '510.00', 'Restaurantes' => '110.00', 'Combustível' => '260.00',
        'Lazer' => '100.00', 'Eletricidade' => '90.00',
    ];

    public function __construct(
        private UserRepository $users,
        private UserPasswordHasherInterface $hasher,
        private EventDispatcherInterface $events,
        private EntityManagerInterface $em,
        private ClockInterface $clock,
        private DeleteUser $deleteUser,
        private CategoryRepository $categories,
        private CreateAccount $createAccount,
        private CreateRecurrenceRule $createRule,
        private RecurringTransactionGenerator $recurrences,
        private RecordTransaction $recordTransaction,
        private CreateTransfer $createTransfer,
        private CreateBudget $createBudget,
        private CreateSavingsGoal $createGoal,
        private ContributeToGoal $contribute,
    ) {
    }

    public function demoUserExists(): bool
    {
        return null !== $this->users->findOneByEmail(self::EMAIL);
    }

    public function demoUserCreatedSince(\DateTimeImmutable $moment): bool
    {
        $user = $this->users->findOneByEmail(self::EMAIL);

        return null !== $user && $user->getCreatedAt() >= $moment;
    }

    /**
     * Substitui a conta de demonstração, se já existir. Se falhar a meio, fica tudo como estava.
     *
     * @return array{transactions: int, transfers: int}
     */
    public function seed(\DateTimeImmutable $until): array
    {
        return $this->em->wrapInTransaction(function () use ($until): array {
            $previous = $this->users->findOneByEmail(self::EMAIL);
            if (null !== $previous) {
                ($this->deleteUser)($previous);
            }

            return $this->fill($this->createUser(), $until);
        });
    }

    /** Não usa o RegisterUser: esse envia o email de confirmação, e este endereço não existe. */
    private function createUser(): User
    {
        $user = new User(self::EMAIL, self::TIMEZONE, 'pt-PT', 'EUR');
        $user->setPasswordHash($this->hasher->hashPassword($user, self::PASSWORD));
        $user->rename('Ana Demo');
        $user->markEmailVerified($this->clock->now());
        $this->users->save($user);
        $this->events->dispatch(new UserRegistering($user->getId()));   // cria as categorias predefinidas

        return $user;
    }

    /** @return array{transactions: int, transfers: int} */
    private function fill(User $user, \DateTimeImmutable $until): array
    {
        $random = new Randomizer(new Mt19937(self::RANDOM_SEED));
        $start = $until->modify('first day of -11 months');
        $category = $this->categoryIds($user);
        $account = fn (string $name, string $type, string $balance): Account => ($this->createAccount)(
            $user, new CreateAccountInput($name, $type, $balance, $start->format('Y-m-d')));
        $accounts = [
            'checking' => $account('Conta à ordem', 'CHECKING', '1500.00'),
            'savings' => $account('Poupança', 'SAVINGS', '3000.00'),
            'cash' => $account('Carteira', 'CASH', '80.00'),
        ];
        $id = array_map(static fn (Account $a): string => $a->getId()->toRfc4122(), $accounts);

        $transactions = 0;
        // no início do mês, para o painel ter receitas em qualquer dia em que se crie a demonstração
        foreach ([
            ['INCOME', 'Salário', '1850.00', 'Salário', 0],
            ['EXPENSE', 'Renda', '750.00', 'Renda', 1],
            ['EXPENSE', 'Internet', '39.99', 'Internet fibra', 7],
        ] as [$type, $name, $amount, $description, $offset]) {
            $rule = ($this->createRule)($user, new CreateRecurrenceRuleInput(
                $id['checking'], $category[$name], $type, $amount, 'MONTHLY',
                $start->modify("+$offset days")->format('Y-m-d'), $description));
            $transactions += $this->recurrences->catchUp($rule, $until);
        }

        $record = function (string $type, string $from, string $name, string $amount, string $description, string $date) use ($user, $id, $category, &$transactions): void {
            ($this->recordTransaction)($user, new CreateTransactionInput($type, $id[$from], $category[$name], $amount, $date, $description));
            ++$transactions;
        };
        $transfers = 0;
        $transfer = function (string $to, string $amount, string $description, string $date) use ($user, $id, &$transfers): void {
            ($this->createTransfer)($user, new CreateTransferInput($id['checking'], $id[$to], $amount, $date, $description));
            ++$transfers;
        };

        for ($day = $start; $day <= $until; $day = $day->modify('+1 day')) {
            $date = $day->format('Y-m-d');
            switch ((int) $day->format('j')) {
                case 2:
                    $transfer('savings', '200.00', 'Poupança mensal', $date);
                    break;
                case 3:
                    $transfer('cash', '70.00', 'Levantamento', $date);
                    break;
                case 5:
                    $record('EXPENSE', 'checking', 'Transportes públicos', '40.00', 'Passe mensal', $date);
                    break;
                case 12:
                    $record('EXPENSE', 'checking', 'Eletricidade', self::amount($random, 4500, 8500), 'EDP', $date);
                    break;
                case 15:
                    if ($random->getInt(1, 100) <= 40) {
                        $record('INCOME', 'checking', 'Outros rendimentos', self::amount($random, 12000, 38000), 'Trabalho extra', $date);
                    }
                    break;
            }
            foreach (self::EXPENSES as [$name, $chance, $min, $max, $from, $descriptions]) {
                if ($random->getInt(1, 100) <= $chance) {
                    $record('EXPENSE', $from, $name, self::amount($random, $min, $max), $descriptions[$random->getInt(0, \count($descriptions) - 1)], $date);
                }
            }
        }

        for ($month = $start; $month <= $until; $month = $month->modify('+1 month')) {
            foreach (self::BUDGETS as $name => $limit) {
                ($this->createBudget)($user, new CreateBudgetInput($category[$name], $month->format('Y-m'), $limit));
            }
        }

        $this->goal($user, 'Fundo de emergência', '6000.00', $until->modify('+12 months'), $id['savings'], '2500.00', $until);
        $this->goal($user, 'Férias de verão', '1500.00', $until->modify('first day of july next year'), $id['savings'], '1100.00', $until);

        return ['transactions' => $transactions, 'transfers' => $transfers];
    }

    private function goal(User $user, string $name, string $target, \DateTimeImmutable $deadline, string $accountId, string $saved, \DateTimeImmutable $on): void
    {
        $goal = ($this->createGoal)($user, new CreateSavingsGoalInput($name, $target, $deadline->format('Y-m-d')));
        ($this->contribute)($user, $goal->getId(), new ContributeInput($accountId, $saved, $on->format('Y-m-d')));
    }

    /** @return array<string, string> o id de cada categoria predefinida, pelo nome */
    private function categoryIds(User $user): array
    {
        $ids = [];
        foreach ($this->categories->listFor($user, false) as $category) {
            $ids[$category->getName()] = $category->getId()->toRfc4122();
        }

        return $ids;
    }

    private static function amount(Randomizer $random, int $minCents, int $maxCents): string
    {
        return number_format($random->getInt($minCents, $maxCents) / 100, 2, '.', '');
    }
}
