# Foundry Financial Model — Backend Contract

Single source of truth for money semantics. UI (Antigravity) must consume
these definitions via `lib/data/*` + hooks, never reconstruct them.

## Core derivation chain

Transaction → who paid (`paid_by`) → who benefited (`splits[].profile_id`)
→ per-person share (`splits[].amount`) → who owes whom (netting) →
settled (`settlements`, confirmed + non-reversed) → outstanding.

`outstanding(split) = max(0, split.amount − Σ confirmed non-reversed settlements)`

The payer's own split never creates debt. Reversed settlements restore
outstanding (enforced identically in `FinancialEngine`, the `split_balances`
view, settlement RPCs, and `split-settlements.tsx`).

## Personal definitions (per user, per org)

| Field | Definition | Source |
|---|---|---|
| `paidByMe` | Project-scope expense amounts fronted by the user | `paid_by == me`, type expense |
| `forMe` | User's own split shares (responsibility, even when they paid) | own `splits[].amount` |
| `owedToMe` | Outstanding others owe the user | others' splits on user's transactions |
| `iOwe` | Outstanding the user owes others | user's splits on others' transactions |
| `netPosition` | `owedToMe − iOwe` (+ = net creditor) | derived |

Personal-scope transactions never create inter-person debt.
Exposed via `getPersonalSummary` / `usePersonalSummary`.

## Transaction type rules

| Type | Venture position | Creates debt | Settled via splits | Project totals | Personal view |
|---|---|---|---|---|---|
| `expense` | − amount | Yes (unpaid splits) | Yes | Yes | Yes (if involved) |
| `income` | + amount | No | No | Yes (revenue) | Yes (if `paid_by` = handled by) |
| `funding` | + amount | No | No | Yes | Yes (if contributor) |
| `transfer` | **No effect (position-neutral)** | No | No | No | Record only |

No `refund`/`adjustment` types exist. Refunds are recorded as `income`
against the same project/category; corrections use edit + reversal audit.
`transfer` records account movement (`paid_by` = from); it must never be
added to position math.

## Venture / project summaries

- `getVentureSummary`: `{ funding, income, expenses, transfers, venturePosition }`,
  `venturePosition = funding + income − expenses`.
- `getProjectFinanceSummary`: `{ expenses, income, funding, position,
  outstanding, contributorIds }` for one project.
- `calculateMetrics` additionally exposes `totalTransfers` (record-only).

## Query infrastructure

`getTransactions(orgId, filters?)` — all filters optional and server-side:
`projectId` (null = unassigned), `type` (single or array), `scope`,
`dateFrom`/`dateTo` (on `transaction_date`), `search` (description/category).
`limit`/`offset` are **opt-in list-view paging only**; aggregate callers must
fetch the full set. Ordering is deterministic
(`transaction_date DESC, id DESC`).

`getTransactionsInvolvingUser(orgId, userId, filters?)` — paid-by OR has-split.

## Invariants (protected by tests in `lib/financial-engine.test.ts`)

1. `Σ split amounts == transaction amount` (RPC-enforced, remainder-to-last).
2. `Σ personal netPositions == 0` (zero-sum, ± rounding).
3. Settlements never create money; reversal restores prior outstanding.
4. Equal/exact modes store `split_type='amount'`; percentage stores
   `split_type='percentage'` + `percentage`; shares mode stores
   `split_type='shares'` + `shares`.

## UI contracts for Antigravity

- Personal Finance Summary → `usePersonalSummary()` (do not hand-roll).
- Venture header → `useVentureSummary()` or dashboard `metrics`.
- Project finance tab → `useProjectFinanceSummary(projectId)`.
- "My transactions" list → `useMyTransactions({type, scope, search…})`.
- Never render placeholder money. Loading/error/empty states only.
- Pagination (`limit`/`offset`) is for flat lists, never for totals.

## Backward compatibility

All changes additive: new columns nullable/defaulted (`scope` default
`'project'`, `split_type` default `'amount'`), new tables/views/functions
only, no historical rewrite, no settlement invalidation. Existing RPC
behavior unchanged.
