<?php

declare(strict_types=1);

namespace App\Import\Application;

use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/** Body of PUT /imports/{id}/mapping. Column indexes start at 0. */
final readonly class MappingInput
{
    public const array DATE_FORMATS = ['d/m/Y', 'd-m-Y', 'd.m.Y', 'Y-m-d'];

    /**
     * @param ','|'.' $decimalSeparator
     */
    public function __construct(
        #[Assert\NotNull, Assert\Range(min: 0, max: 99)] public ?int $dateColumn = null,
        #[Assert\NotNull, Assert\Range(min: 0, max: 99)] public ?int $descriptionColumn = null,
        #[Assert\Choice(choices: self::DATE_FORMATS)] public string $dateFormat = 'd/m/Y',
        #[Assert\Range(min: 0, max: 99)] public ?int $amountColumn = null,
        #[Assert\Range(min: 0, max: 99)] public ?int $debitColumn = null,
        #[Assert\Range(min: 0, max: 99)] public ?int $creditColumn = null,
        #[Assert\Choice(choices: [',', '.'])] public string $decimalSeparator = ',',
        public bool $hasHeader = true,
    ) {
    }

    #[Assert\Callback]
    public function validateColumns(ExecutionContextInterface $context): void
    {
        $hasDebitOrCredit = null !== $this->debitColumn || null !== $this->creditColumn;
        if ((null === $this->amountColumn) === !$hasDebitOrCredit
            || ($hasDebitOrCredit && (null === $this->debitColumn || null === $this->creditColumn))) {
            $context->buildViolation('Use amountColumn, or debitColumn together with creditColumn.')
                ->atPath('amountColumn')->addViolation();

            return;
        }
        $used = array_filter($this->columns(), static fn (?int $c): bool => null !== $c);
        if (\count($used) !== \count(array_unique($used))) {
            $context->buildViolation('Each column can only have one role.')->atPath('dateColumn')->addViolation();
        }
    }

    /** @return array{dateColumn: ?int, descriptionColumn: ?int, amountColumn: ?int, debitColumn: ?int, creditColumn: ?int} */
    public function columns(): array
    {
        return [
            'dateColumn' => $this->dateColumn,
            'descriptionColumn' => $this->descriptionColumn,
            'amountColumn' => $this->amountColumn,
            'debitColumn' => $this->debitColumn,
            'creditColumn' => $this->creditColumn,
        ];
    }

    /** @return array<string, int|string|bool|null> what is stored in import_batch.mapping and returned by the API */
    public function toArray(): array
    {
        return [
            ...$this->columns(),
            'dateFormat' => $this->dateFormat,
            'decimalSeparator' => $this->decimalSeparator,
            'hasHeader' => $this->hasHeader,
        ];
    }
}
