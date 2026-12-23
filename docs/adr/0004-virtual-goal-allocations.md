# 4. Virtual goal allocations

Status: Accepted · 2026-12

## Context

Setting money aside for a goal does not move it: it stays in the same bank account. Recording it as a transaction would change balances that have to match the bank's, and would show up in reports as spending.

## Decision

A `GoalContribution` only says that part of an account's balance is reserved for a goal. It creates no transaction.

Each account shows what is still free: `available = balance − allocated`. If that goes below zero, the API returns `warning: true`, but nothing is blocked.

## Consequences

- **Good:** balances and reports reflect only real movements.
- **Good:** several goals can share one savings account.
- **Bad:** people can reserve more than they have. We warn them instead of refusing, because the balance can also drop after the contribution.
