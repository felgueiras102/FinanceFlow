<?php

declare(strict_types=1);

namespace App\Identity\Application\Validation;

use App\Identity\Application\LeakedPasswords;
use Symfony\Component\Validator\Constraint;
use Symfony\Component\Validator\ConstraintValidator;

final class NotLeakedPasswordValidator extends ConstraintValidator
{
    public function __construct(private readonly LeakedPasswords $leaked)
    {
    }

    public function validate(mixed $value, Constraint $constraint): void
    {
        \assert($constraint instanceof NotLeakedPassword);
        if (\is_string($value) && '' !== $value && $this->leaked->contains($value)) {
            $this->context->addViolation($constraint->message);
        }
    }
}
