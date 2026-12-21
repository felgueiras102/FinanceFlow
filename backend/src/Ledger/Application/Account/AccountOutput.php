<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use App\Ledger\Domain\Account;
use App\Ledger\Infrastructure\AccountSummary;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Money\Money;

final readonly class AccountOutput
{
    public function __construct(
        public string $id, public string $name, public string $type, public string $openingBalance,
        public string $openingDate, public string $currency, public bool $archived, public string $balance,
        public int $transactionCount,
        /** ISO 8601 em UTC; null se a conta não está arquivada, ou foi arquivada antes de a data ser guardada */
        public ?string $archivedAt = null,
        public ?string $creditLimit = null, public ?string $creditUsed = null, public ?string $creditAvailable = null,
        // reservado para objetivos de poupança (AccountAllocations)
        public string $allocated = '0.00',
        // balance - allocated; pode ser negativo
        public string $available = '0.00',
        // há dinheiro reservado e available < 0: só um aviso, não bloqueia contribuições nem transações.
        // Sem nada reservado não há aviso, mesmo com saldo negativo (ex.: um cartão de crédito).
        public bool $warning = false,
        public ?string $institution = null,
        public ?string $iban = null,
        public ?string $cardLastDigits = null,
        /** Y-m-d do movimento mais recente; null sem movimentos */
        public ?string $lastTransactionDate = null,
    ) {
    }

    /**
     * @param AccountSummary $summary   o saldo e o número de transações, do AccountBalances
     * @param ?Money         $allocated o total reservado, do AccountAllocations (null = nada)
     */
    public static function from(Account $a, AccountSummary $summary, ?Money $allocated = null): self
    {
        $balance = $summary->balance;
        $allocated ??= Money::zero($a->getCurrency());
        $available = $balance->minus($allocated);
        $limit = $a->getCreditLimit();
        // Num cartão, o saldo negativo é o que se deve. Pago a mais, não há nada usado.
        $used = $balance->isNegative() ? $balance->negated() : Money::zero($a->getCurrency());

        return new self((string) $a->getId(), $a->getName(), $a->getType()->value,
            MoneyFactory::toApi($a->getOpeningBalance()), $a->getOpeningDate()->format('Y-m-d'),
            $a->getCurrency(), $a->isArchived(), MoneyFactory::toApi($balance),
            $summary->transactions,
            $a->getArchivedAt()?->format(\DateTimeInterface::ATOM),
            null === $limit ? null : MoneyFactory::toApi($limit),
            null === $limit ? null : MoneyFactory::toApi($used),
            // pode ficar negativo: é assim que se vê que o limite foi passado
            null === $limit ? null : MoneyFactory::toApi($limit->minus($used)),
            MoneyFactory::toApi($allocated),
            MoneyFactory::toApi($available),
            $allocated->isPositive() && $available->isNegative(),
            $a->getInstitution(),
            $a->getIban(),
            $a->getCardLastDigits(),
            $summary->lastTransactionDate,
        );
    }
}
