<?php

declare(strict_types=1);

namespace App\Import\Domain;

/**
 * Groups descriptions of the same merchant: "COMPRA 1234 PINGO DOCE LISBOA" and
 * "Pingo Doce · compras da semana" both give "pingo doce".
 *
 * Keeps the first two useful words, because the shop or the city usually come next.
 * Words with digits are card numbers, dates or references. Months are removed, so that
 * "RENDA MARCO" and "RENDA ABRIL" give the same key.
 */
final class MerchantKey
{
    private const array NOISE = [
        'compra', 'compras', 'pag', 'pagamento', 'serv', 'servicos', 'trf', 'transf', 'transferencia', 'dd', 'mb', 'mbway',
        'de', 'da', 'do', 'das', 'dos', 'para', 'a', 'o', 'e', 'em', 'no', 'na',
        'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
    ];

    /** Empty string when no useful word is left. */
    public static function of(string $description): string
    {
        $ascii = transliterator_transliterate('Any-Latin; Latin-ASCII; Lower()', $description);
        $words = preg_split('/[^a-z0-9]+/', false === $ascii ? mb_strtolower($description) : $ascii, -1, \PREG_SPLIT_NO_EMPTY) ?: [];
        $words = array_filter($words, static fn (string $w): bool => 1 !== preg_match('/\d/', $w) && !\in_array($w, self::NOISE, true));

        return implode(' ', \array_slice(array_values($words), 0, 2));
    }
}
