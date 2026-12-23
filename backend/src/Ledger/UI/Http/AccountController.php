<?php

declare(strict_types=1);

namespace App\Ledger\UI\Http;

use App\Identity\Domain\User;
use App\Ledger\Application\Account\AccountAllocations;
use App\Ledger\Application\Account\AccountOutput;
use App\Ledger\Application\Account\CreateAccount;
use App\Ledger\Application\Account\CreateAccountInput;
use App\Ledger\Application\Account\UpdateAccountInput;
use App\Ledger\Application\Recurrence\PauseRules;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Ledger\Infrastructure\AccountBalances;
use App\Ledger\Infrastructure\AccountRepository;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Money\Money;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Uid\Uuid;

#[Route('/api/v1/accounts')]
final class AccountController extends AbstractController
{
    public function __construct(
        private AccountRepository $accounts,
        private AccountBalances $balances,
        private AccountAllocations $allocations,
        private EntityManagerInterface $em,
    ) {
    }

    /**
     * ?asOf=YYYY-MM-DD dá o saldo no fim desse dia. As alocações (allocated/available) são sempre as atuais.
     */
    #[Route('', methods: ['GET'], name: 'account_list')]
    public function list(
        #[CurrentUser] User $user,
        #[MapQueryParameter(validationFailedStatusCode: 422)] bool $includeArchived = false,
        #[MapQueryParameter] ?string $asOf = null,
    ): JsonResponse {
        // duas queries fixas para todas as contas: saldos e alocações
        $summaries = $this->balances->summariesForUser($user, self::parseAsOf($asOf));
        $allocated = $this->allocations->byAccount($user);

        return $this->json(array_map(
            static fn (Account $a): AccountOutput => AccountOutput::from($a, $summaries[$a->getId()->toRfc4122()], self::allocatedTo($a, $allocated)),
            $this->accounts->listFor($user, $includeArchived),
        ));
    }

    #[Route('', methods: ['POST'], name: 'account_create')]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] CreateAccountInput $in, CreateAccount $create): JsonResponse
    {
        $account = $create($user, $in);

        return $this->json($this->output($account), 201);
    }

    #[Route('/{id}', methods: ['GET'], requirements: ['id' => Requirement::UUID], name: 'account_show')]
    public function show(Uuid $id, #[CurrentUser] User $user, #[MapQueryParameter] ?string $asOf = null): JsonResponse
    {
        $date = self::parseAsOf($asOf);
        $account = $this->get($id, $user);

        return $this->json($this->output($account, $date));
    }

    #[Route('/{id}', methods: ['PATCH'], requirements: ['id' => Requirement::UUID], name: 'account_update')]
    public function update(Uuid $id, #[CurrentUser] User $user, #[MapRequestPayload] UpdateAccountInput $in): JsonResponse
    {
        $account = $this->get($id, $user);
        if (null !== $in->name) {
            $account->rename($in->name);
        }
        // primeiro o tipo: assim muda-se para cartão e define-se o limite no mesmo pedido
        if (null !== $in->type) {
            $account->changeType(AccountType::from($in->type));
        }
        if (null !== $in->creditLimit) {
            $account->changeCreditLimit('' === $in->creditLimit ? null : MoneyFactory::fromInput($in->creditLimit, $account->getCurrency()));
        }
        if (null !== $in->institution || null !== $in->iban || null !== $in->cardLastDigits) {
            $account->changeBankDetails($in->institution ?? $account->getInstitution(), $in->iban ?? $account->getIban(),
                $in->cardLastDigits ?? $account->getCardLastDigits());
        }
        $this->em->flush();

        return $this->json($this->output($account));
    }

    #[Route('/{id}/archive', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'account_archive')]
    public function archive(Uuid $id, #[CurrentUser] User $user, PauseRules $pauseRules): JsonResponse
    {
        $account = $this->get($id, $user);
        $account->archive();
        $pauseRules->forAccount($account);
        $this->em->flush();

        return new JsonResponse(null, 204);
    }

    /** As recorrências que ficaram em pausa não se retomam sozinhas: o utilizador escolhe quais. */
    #[Route('/{id}/unarchive', methods: ['POST'], requirements: ['id' => Requirement::UUID], name: 'account_unarchive')]
    public function unarchive(Uuid $id, #[CurrentUser] User $user): JsonResponse
    {
        $this->get($id, $user)->unarchive();
        $this->em->flush();

        return new JsonResponse(null, 204);
    }

    private function get(Uuid $id, User $user): Account
    {
        $account = $this->accounts->findOwned($id, $user);

        return $account instanceof Account ? $account : throw new NotFoundHttpException('Account not found.');
    }

    private function output(Account $account, ?\DateTimeImmutable $asOf = null): AccountOutput
    {
        return AccountOutput::from($account, $this->balances->summaryFor($account, $asOf),
            self::allocatedTo($account, $this->allocations->byAccount($account->getUser())));
    }

    /** @param array<string, numeric-string> $allocated do AccountAllocations */
    private static function allocatedTo(Account $account, array $allocated): Money
    {
        // "150.0000" → 150.00 na escala da moeda (as contribuições estão sempre na moeda da conta)
        return Money::of($allocated[$account->getId()->toRfc4122()] ?? '0', $account->getCurrency());
    }

    private static function parseAsOf(?string $asOf): ?\DateTimeImmutable
    {
        if (null === $asOf) {
            return null;
        }
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $asOf);
        if (false === $date || $date->format('Y-m-d') !== $asOf || str_starts_with($asOf, '0000')) {   // o Postgres não tem ano 0
            throw new UnprocessableEntityHttpException('asOf must be a date in YYYY-MM-DD format.');
        }

        return $date;
    }
}
