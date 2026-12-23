<?php

declare(strict_types=1);

namespace App\Identity\Application\Validation;

use Symfony\Component\Validator\Constraint;

/** Recusa palavras-passe que já apareceram em fugas de dados: são as primeiras que um atacante tenta. */
#[\Attribute(\Attribute::TARGET_PROPERTY)]
final class NotLeakedPassword extends Constraint
{
    public string $message = 'This password appeared in a data breach. Choose another one.';
}
