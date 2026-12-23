<?php

declare(strict_types=1);

namespace App\Ledger\Application\Account;

use App\Identity\Domain\User;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\AccountType;
use App\Shared\Domain\Money\InvalidAmount;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Math\Exception\RoundingNecessaryException;
use Brick\Money\Money;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

final class CreateAccount
{
    public function __construct(private EntityManagerInterface $em)
    {
    }

    public function __invoke(User $user, CreateAccountInput $in): Account
    {
        $currency = strtoupper($in->currency ?? $user->getBaseCurrency());
        if ($currency !== $user->getBaseCurrency()) {
            throw new UnprocessableEntityHttpException('Account currency must match your base currency.');
        }
        try {
            $openingBalance = Money::of($in->openingBalance, $currency);
        } catch (RoundingNecessaryException) {
            throw new InvalidAmount(sprintf('Amount "%s" has too many decimal places for %s.', $in->openingBalance, $currency));
        }
        $account = new Account(
            $user, $in->name, AccountType::from($in->type),
            $openingBalance,
            new \DateTimeImmutable($in->openingDate),
        );
        if (null !== $in->creditLimit) {
            $account->changeCreditLimit(MoneyFactory::fromInput($in->creditLimit, $currency));
        }
        $account->changeBankDetails($in->institution, $in->iban, $in->cardLastDigits);
        $this->em->persist($account);
        $this->em->flush();

        return $account;
    }
}
