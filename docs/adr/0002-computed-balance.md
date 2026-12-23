# 2. Computed balance

Status: Accepted · 2026-12

## Context

The balance could be stored on the account and updated on every write, or calculated from the transactions on every read. A stored balance is faster to read, but every write path (edits, reversals, transfers, CSV imports, recurrences) has to keep it right, including under concurrency.

## Decision

The balance is never stored. It is the opening balance plus income and incoming transfers, minus expenses and outgoing transfers, up to a given day.

One grouped query calculates it for all of a user's accounts (`AccountBalances`), using the index on `(account_id, transaction_date)`.

## Consequences

- **Good:** the balance cannot drift from the transactions, so nothing has to be reconciled.
- **Good:** the balance on any past day (`?asOf=`) comes from the same query.
- **Bad:** reads get slower as the history grows. That is acceptable for one person's data; if it stops being so, monthly snapshots can be added without changing the API.
