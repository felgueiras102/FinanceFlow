<?php

declare(strict_types=1);

namespace App\Import\Domain;

use Symfony\Component\Uid\Uuid;

/**
 * Identifies one bank movement: sha256(account|date|signed amount|normalized description).
 *
 * The description is lower case, without accents and with single spaces, so that the same
 * movement exported twice with different spacing or case gives the same fingerprint.
 * Changing this formula stops the detection of rows imported before the change.
 */
final class Fingerprint
{
    /** @param string $amount signed, with 2 decimals, as returned by PtNumberParser ("-45.20") */
    public static function of(Uuid $accountId, \DateTimeImmutable $date, string $amount, string $description): string
    {
        $normalized = transliterator_transliterate('Any-Latin; Latin-ASCII; Lower()', $description);
        $normalized = preg_replace('/\s+/u', ' ', trim(false === $normalized ? mb_strtolower($description) : $normalized)) ?? '';

        return hash('sha256', implode('|', [$accountId->toRfc4122(), $date->format('Y-m-d'), $amount, $normalized]));
    }
}
