# 1. Transfers as two ledger legs

Status: Accepted · 2026-12

## Context

A transfer changes two accounts at once. If only one side is saved, money appears or disappears. Moving money between your own accounts is also neither income nor an expense, so reports must leave it out.

## Decision

A `Transfer` owns two rows in `transaction`: a `TRANSFER_OUT` on the source account and a `TRANSFER_IN` on the destination. All three are written in one database transaction (`CreateTransfer`).

The legs have no category and are only created, edited and reversed through the transfer. `CHECK` constraints enforce that a row has a `transfer_id` if and only if it is a leg.

## Consequences

- **Good:** an account balance is still just the sum of its own transactions, with no special case for transfers.
- **Good:** reports exclude transfers by `type`.
- **Bad:** every transfer takes three rows.
- **Bad:** editing or reversing a single leg is refused with a `422`, and clients have to know that.
