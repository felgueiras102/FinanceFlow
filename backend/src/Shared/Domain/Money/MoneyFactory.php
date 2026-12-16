<?php

declare(strict_types=1);

namespace App\Shared\Domain\Money;

use Brick\Math\Exception\RoundingNecessaryException;
use Brick\Money\Exception\UnknownCurrencyException;
use Brick\Money\Money;

final class MoneyFactory
{
    /**
     * Converte o valor recebido na API ("12.34") num Money.
     * Rejeita formatos inválidos, negativos, zero e casas decimais a mais para a moeda.
     *
     * @throws InvalidAmount
     */
    public static function fromInput(string $amount, string $currency): Money
    {
        // Limites de NUMERIC(19,4). O modificador D impede que "$" aceite uma newline final.
        if (1 !== preg_match('/^\d{1,15}(\.\d{1,4})?$/D', $amount)) {
            throw new InvalidAmount(sprintf('Invalid amount "%s". Use a positive decimal such as "12.34".', $amount));
        }

        try {
            $money = Money::of($amount, $currency);
        } catch (RoundingNecessaryException) {
            throw new InvalidAmount(sprintf('Amount "%s" has too many decimal places for %s.', $amount, $currency));
        } catch (UnknownCurrencyException) {
            throw new InvalidAmount(sprintf('Unknown currency "%s".', $currency));
        }

        if (!$money->isPositive()) {
            throw new InvalidAmount('Amount must be greater than zero.');
        }

        return $money;
    }

    /** Formato dos montantes nas respostas JSON: string decimal com as casas da moeda ("123.45"). */
    public static function toApi(Money $money): string
    {
        return (string) $money->getAmount();
    }
}
