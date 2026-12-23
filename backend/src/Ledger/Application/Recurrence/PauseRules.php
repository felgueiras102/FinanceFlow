<?php

declare(strict_types=1);

namespace App\Ledger\Application\Recurrence;

use App\Audit\Application\AuditLogger;
use App\Ledger\Domain\Account;
use App\Ledger\Domain\Category;
use App\Ledger\Domain\Recurrence\RecurrenceRule;
use App\Ledger\Domain\Recurrence\RecurrenceStatus;
use App\Ledger\Infrastructure\RecurrenceRuleRepository;

/**
 * Numa conta ou categoria arquivada não se lança nada: as regras ficam em pausa e o utilizador
 * decide se as retoma. Não faz flush(): grava-se com a alteração de quem chama.
 */
final readonly class PauseRules
{
    public function __construct(private RecurrenceRuleRepository $rules, private AuditLogger $audit)
    {
    }

    public function forAccount(Account $account): void
    {
        foreach ($this->rules->findBy(['account' => $account, 'status' => RecurrenceStatus::ACTIVE]) as $rule) {
            $this->pause($rule, 'account_archived');
        }
    }

    public function forCategory(Category $category): void
    {
        foreach ($this->rules->findBy(['category' => $category, 'status' => RecurrenceStatus::ACTIVE]) as $rule) {
            $this->pause($rule, 'category_archived');
        }
    }

    public function pause(RecurrenceRule $rule, string $reason): void
    {
        $rule->pause();
        $this->audit->record($rule->getUser(), 'recurrence.paused', 'recurrence_rule', $rule->getId(), ['reason' => $reason]);
    }
}
