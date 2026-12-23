# 5. Single currency in v1

Status: Accepted · 2026-12

## Context

Adding up accounts in different currencies needs exchange rates by date, a source for them, and rules for rounding and revaluation. The blueprint leaves currency conversion out of the first version.

## Decision

Each user has one base currency and every account must use it. The base currency cannot change once there is financial data.

Amounts are still stored with their currency and handled as `Brick\Money` values, never as floats, so the data model does not assume a single currency.

## Consequences

- **Good:** totals and reports are plain sums, and always exact.
- **Bad:** an account in another currency cannot be registered in v1.
- **Later:** supporting several currencies means allowing one per account and adding exchange rates by date. Existing rows would not need to change.
