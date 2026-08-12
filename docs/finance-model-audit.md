# Foundry Finance Model Audit

## 1. Executive Summary

Foundry's financial backend is technically correct — every RPC, trigger, and constraint works as intended. The problem is at the conceptual layer: the current product conflates several distinct financial operations into a single `transactions` table with overloaded semantics, and the dashboard/reports present confusing metrics that mix venture finance with personal finance and co-founder accounting.

**This is NOT a backend bug report.** It is a product design audit identifying where the current model confuses users and where it deviates from intuitive co-founder venture ledger semantics.

---

## 2. Current Architecture

```
UI (React)
  → hooks/use-org-data.ts (React Query)
    → lib/data.ts (data layer)
      → supabase.rpc("create_project_expense") etc.
        → internal.* RPCs (SECURITY DEFINER)
          → public tables + triggers
            → RLS policies
              → authenticated user + org membership check
```

All financial calculations flow through `FinancialEngine` class methods, which aggregate transactions + splits + settlements client-side. The backend RPCs handle server-side validation for split modes, settlement creation, and debt graph computation.

---

## 3. Current Financial Model

### Transaction Types (4 values in `transactions.type`)

| Type | Intended Meaning | Uses Splits? | Current Behavior |
|------|-----------------|-------------|-----------------|
| `expense` | Money spent | Yes, if `scope=project` | Split or single entry |
| `income` | Money received | No | Single entry, `profile_id=paidBy` |
| `funding` | Founder contribution | No | Single entry, `profile_id=paidBy` |
| `transfer` | Member-to-member payment | No | Single entry |

### The Split Confusion

All transactions ALWAYS create at least one `transaction_splits` row, even when there's nothing to split. A `funding` transaction creates one split for the contributor. An `income` transaction creates one split. This leaks the split data model into non-split concepts.

**The splits table should be used ONLY for shared expenses.** Non-split transactions should not create split rows.

### Scope (2 values)

| Scope | Meaning |
|-------|---------|
| `project` | Venture-level, visible to all org members |
| `personal` | Private to the `paid_by` user |

---

## 4. Problems Found

### P1: Every transaction creates a split row (even non-split types)

Funding, income, personal expenses, and transfers all create a single `transaction_splits` row with `profile_id = paid_by`. This is an implementation artifact that:
- Pollutes the splits table with meaningless rows
- Makes queries harder (must always check `split_mode` or `type`)
- Confuses developers ("does this transaction have splits?" → always yes)

**Fix:** Non-split transaction types should NOT insert into `transaction_splits`. The engine should check `t.split_mode IS NULL` instead of `t.splits.length > 0`.

### P2: "Available Cash" is not cash

`availableCash = totalFunding + totalIncome - totalExpense`

This is an accrual-based net position, not actual cash. It sums ALL income (including founder contributions and personal income) and subtracts ALL expenses. This is misleading because:
- Founder funding may not be actual cash in a bank account
- Income may include unpaid invoices
- Expenses may include credit card charges not yet paid
- Personal income is mixed with venture income

### P3: "Monthly Burn" is not monthly

`monthlyBurnRate = totalExpense`

This is total expenses over ALL TIME, not per month. A venture tracking burn rate expects `last_30_days_expenses` or `average_monthly_expenses`.

### P4: Dashboard duplicates "Pending Splits" and SettleUpPanel

The "Pending Splits" metric card shows `pendingSplitTotal` (what others owe the current user). The SettleUpPanel also shows "YOU OWE" and "OWED TO YOU." And there's a separate "Co-founder Balances" matrix lower down. Three UI elements showing overlapping balance data.

### P5: Quick Add scope selector is confusing

Users must choose "Project Venture" vs "Personal Finance" before selecting the transaction type. This is backwards — users think about WHAT they want to record (expense, income) before WHERE it belongs. The current flow requires: scope → type → fields.

### P6: Founder Funding is a `funding` type transaction

`funding` transactions are rendered identically to other types in the ledger — same badge style, same card format. A ₹100,000 founder contribution looks visually identical to a ₹100 expense. Funding and expenses need distinct visual treatment.

### P7: `calculateFounderSettlementSummaries` uses gross data

This method computes `fairShare = totalExpensePool / N` and compares each founder's total paid against this. It does NOT consult settlements. This is used for investor PDF exports but the name "Settlements" suggests it reflects actual settlement state.

### P8: Sync state is always "synced"

Every transaction shows a sync status badge (synced/pending/offline). But Foundry has no external sync. This is misleading — the badge implies an integration that doesn't exist. Only calendar events with Google Calendar integration should show sync status.

### P9: Income merges venture revenue + personal income

The `totalIncome` metric on the dashboard and reports includes ALL `income` type transactions regardless of scope. A ₹50,000 personal salary deposited by User A inflates the venture's "Total Income" number.

### P10: Transaction cards overload information

The transactions list row shows: type badge + scope badge + description + date + paid-by + sync badge + split count + settlement status + amount + context menu. This is visually overwhelming. Users cannot quickly answer "who owes what."

---

## 5. Canonical Transaction Taxonomy

### Recommended Transaction Types (replacing current 4)

| # | Type | Category | Scope | Creates Splits? | Affects Cash? | Creates Founder Debt? |
|---|------|----------|-------|----------------|--------------|----------------------|
| 1 | `venture_revenue` | MONEY IN | project | No | Yes (increases) | No |
| 2 | `founder_funding` | MONEY IN | project | No | Yes (increases) | No — this is a contribution, not debt |
| 3 | `venture_expense` | MONEY OUT | project | Optional (shared=yes) | Yes (decreases) | Yes, if shared |
| 4 | `founder_compensation` | MONEY OUT | project | No | Yes (decreases) | No — this is an expense, not a split |
| 5 | `founder_withdrawal` | MONEY OUT | project | No | Yes (decreases) | No |
| 6 | `settlement` | FOUNDER-TO-FOUNDER | project | No | No (neutral) | Reduces existing debt |
| 7 | `personal_income` | PERSONAL | personal | No | No (personal) | No |
| 8 | `personal_expense` | PERSONAL | personal | No | No (personal) | No |
| 9 | `transfer` | TRANSFER | either | No | Depends | No |

**Key changes from current model:**
- `income` is split into `venture_revenue` and `personal_income`
- `expense` is split into `venture_expense` (can be shared) and `personal_expense`
- `funding` becomes `founder_funding` (clearer naming)
- `settlement` gets its own type (currently settlements are a separate table)
- `founder_compensation` and `founder_withdrawal` are new distinct types

### Implementation Strategy for Current Schema

The current `transactions.type` check constraint allows `income/expense/funding/transfer`. Rather than adding new enum values (which requires a migration with potential downtime), we can:

**Option A (recommended for v2.x):** Add new transaction types to the check constraint. This is a safe migration — existing rows keep their type, new types are available.
   - Add: `venture_revenue`, `founder_funding`, `venture_expense`, `founder_compensation`, `founder_withdrawal`
   - Keep: `expense`, `income`, `funding` (for backward compatibility)
   - Map old types to new types in UI logic

**Option B (minimal):** Use the existing 4 types plus `scope` to derive meaning:
   - `type=income, scope=project` → Venture Revenue
   - `type=income, scope=personal` → Personal Income
   - `type=funding, scope=project` → Founder Funding
   - `type=expense, scope=project, split_mode IS NOT NULL` → Shared Venture Expense
   - `type=expense, scope=project, split_mode IS NULL` → Solo Venture Expense
   - `type=expense, scope=personal` → Personal Expense

Option B works with no schema changes and is recommended for immediate implementation.

---

## 6. Transaction Lifecycle Definitions

### Shared Venture Expense
```
1. User opens Quick Add → selects "Shared Expense"
2. Fills: amount, category, paid_by, participants, split method, project, description
3. RPC creates: transaction (type=expense, scope=project, split_mode=X) + splits
4. Each participant's outstanding = their share
5. The payer is automatically settled on their own share
6. Other participants see their outstanding in SettleUpPanel
7. Participant "Marks as Paid" → creates settlement record
8. OR payer "Marks as Received" → creates settlement record
9. Settlement reduces outstanding for that split
10. Full settlement → outstanding = 0
```

### Founder Funding
```
1. User opens Quick Add → selects "Founder Funding"
2. Fills: amount, contributed_by, description, date
3. Creates: transaction (type=funding OR type=income, scope=project)
4. No splits created
5. Venture cash increases
6. No founder debt created
7. Appears in reports as contribution, not expense
```

### Venture Revenue
```
1. User opens Quick Add → selects "Venture Revenue"
2. Fills: amount, received_from, project, deposited_into, date, description
3. Creates: transaction (type=income, scope=project)
4. No splits created
5. Venture cash increases
6. Appears in revenue reports
```

### Founder Compensation
```
1. User opens Quick Add → selects "Founder Payment" (salary/withdrawal)
2. Fills: amount, paid_to, type (salary/withdrawal), period, date, description
3. Creates: transaction (type=expense, scope=project)
4. No splits created — this is NOT shared
5. Venture cash decreases
6. Category distinguishes salary vs withdrawal
```

### Personal Income/Expense (private)
```
1. User opens Quick Add → selects "Personal Income" or "Personal Expense"
2. Fills: amount, category, description, date
3. Creates: transaction (type=income or expense, scope=personal)
4. paid_by auto-locked to current user
5. Only the creating user can see this transaction (RLS)
6. Never appears in venture metrics, debt calculations, or other users' views
```

---

## 7. Founder Balance Rules

### Who owes whom: ONLY shared venture expenses

**Authoritative formula:**
```
For each shared expense (type=expense, scope=project, split_mode IS NOT NULL):
  Payer = transaction.paid_by
  For each participant (split.profile_id != payer):
    outstanding = split.amount - SUM(confirmed non-reversed settlements)
    If outstanding > 0:
      Debtor = participant
      Creditor = payer
```

**Net balances (simplified debt graph):**
```
foreach member M in org:
  net[M] = SUM(outstanding where M is payer)
         - SUM(outstanding where M is debtor)
  
Creditors: net > 0 (others owe them)
Debtors: net < 0 (they owe others)
Greedy matching → minimum settlement graph
```

### What does NOT create founder debt:
- Founder funding (the contributor already gave money — no one owes them)
- Venture revenue (belongs to the venture, not distributed to founders)
- Founder compensation (venture expense, not founder debt)
- Founder withdrawal (venture expense, not founder debt)
- Personal income/expense/transfer (private, not venture)
- Settlements (they REDUCE debt, don't create it)

---

## 8. Cash Rules

### Current: `availableCash = funding + income - expense`

**Problems:** Aggregates all-time totals, mixes personal + venture, doesn't account for receivables/payables, not actual cash.

### Recommended: Separate venture and personal

**Venture position:** `venture_cash = SUM(founder_funding) + SUM(venture_revenue) - SUM(venture_expenses) - SUM(founder_compensation)`

**Personal (per user):** separate, only visible to that user.

**Display:** "Venture Position" (not "Available Cash") with a note: "Total funding + revenue − expenses"

---

## 9. Revenue Rules

### Venture Revenue: Money the venture earned

- Source: client/customer
- Belongs to: the venture (not distributed to founders)
- Effect: increases venture cash
- No splits (revenue is not shared between founders)
- Category: can differentiate service revenue, product revenue, interest, etc.

### Revenue received by a founder personally:
```
Transaction 1: type=venture_revenue, amount=₹100,000, source="Client X"
  → Records the revenue event

Transaction 2: type=founder_funding (or transfer), amount=₹100,000
  → Records the founder moving the money into venture
  → Or a receivable note: "₹100,000 held by Arron, not yet transferred"
```

This needs a "held by" concept or a receivable tracking mechanism.

---

## 10. Funding Rules

Founder funding increases venture cash. It creates NO debt. The contributor is not owed anything by the venture or other founders.

Multiple contributions from the same founder sum up. Reports should show contribution history per founder.

---

## 11. Salary / Compensation Rules

Founder compensation is a venture expense paid to a founder. It does NOT split across founders — it is a direct payment.

Categories differentiate: "Founder Salary", "Founder Bonus", "Founder Stipend".

A compensation transaction should reference the recipient founder as `paid_by` (the venture pays them — `paid_by` currently means "who paid", but for compensation it means "who received").

**Current schema limitation:** `paid_by` means "who PAID." For a salary payment, the venture pays the founder. The `paid_by` field should point to the venture account, not the founder. This field is ambiguous for compensation/withdrawal types.

**Recommendation:** Add a `paid_to` field (nullable) for outflow transactions where the recipient differs from the venture. For shared expenses, `paid_to` is NULL. For compensation/withdrawal, `paid_to` is the recipient founder.

---

## 12. Withdrawal Rules

A withdrawal differs from salary in:
- Salary is periodic, expected, compensation
- Withdrawal is one-time, owner-draw, return of capital

Otherwise identical: both are venture outflows to a specific founder.

---

## 13. Personal Finance Rules

Personal transactions (`scope='personal'`) are:
- Visible ONLY to the creating user (RLS enforces this)
- NEVER included in venture metrics
- NEVER included in debt calculations
- NEVER shown to other org members
- Used only for the user's own financial tracking

RLS correctly prevents cross-user access. No changes needed.

---

## 14. Dashboard Redesign Specification

### Current Metrics (all 4 need replacement)

| Current | Problem | Replace With |
|---------|---------|--------------|
| Available Cash | Includes personal income, all-time total, not cash | **Venture Position**: `funding + revenue - expenses - compensation`. Project-scope only. |
| Monthly Burn | Not monthly (all-time expenses) | **This Month's Expenses**: `SUM(expense WHERE transaction_date > 30 days ago)`. Project scope. |
| Total Income | Mixes venture + personal income | **Revenue This Month** + separate personal finance section |
| Pending Splits | What others owe current user only | Covered by **SettleUpPanel** (already present). Remove the duplicate card. |

### New Dashboard Layout

```
VENTURE OVERVIEW
├── Venture Position       (funding + revenue - expenses - compensation)
├── Revenue This Month     (venture revenue, last 30 days)  
├── Expenses This Month    (venture expenses, last 30 days)
└── Founder Funding Total  (all-time contributions)

SPREAD BALANCES (SettleUpPanel — already exists)
├── YOU OWE        (per person, amounts, split counts)
└── OWED TO YOU    (per person, amounts, split counts)

PLANNING STRIP (keep)
├── Upcoming Events
├── Open Tasks
└── Outstanding Summary

COST DISTRIBUTION (keep)
└── Per-project expense bars

RECENT ACTIVITY
└── Latest 5 transactions (filtered to project scope)
```

### Removed from Dashboard
- "Pending Splits" metric card (duplicates SettleUpPanel)
- "Co-founder Balances" matrix (duplicates SettleUpPanel)
- Personal finance totals mixed into venture metrics

---

## 15. Ledger Redesign Specification

### Current Transaction Row (10+ data points, overwhelming)

```
[type badge] [scope badge] description
date • Paid by X • sync badge
Split (N members): EQUAL mode
[Settlement controls: You owe ₹X | Pay | Mark as Paid | Copy UPI]
amount    [menu]
```

### Recommended Transaction Card

```
CARD STYLE BY TYPE:
  Expense:     rose left-border,       "Arron paid ₹3,000 for AWS"
  Revenue:     emerald left-border,     "₹100,000 from Client X"
  Funding:     purple left-border,     "Sivek contributed ₹50,000"
  Settlement:  blue left-border,       "Sivek settled ₹1,500 with Arron"
  Compensation: amber left-border,     "₹30,000 paid to Sivek (Salary)"
  Personal:    muted left-border,      "₹500 groceries"

CARD CONTENT:
  [amount]  [category/title]
  [paid_by / received_by / contributed_by]
  [date]
  [project badge, if applicable]
  [Split indicator: "Split between Arron & Sivek" — shown ONLY if shared]
  [Settlement status: "Settled" / "₹500 outstanding" — shown ONLY if shared]
```

### Remove from Transaction View
- "Synced" badge (no sync exists, misleading)
- "Scope" badge (distinction is by card color/position, not a badge)
- Split count and mode text ("Split (2 members): EQUAL mode" → just show participant names)
- "split_type", "split_mode", "net debt graph" terminology

---

## 16. Quick Add Redesign Specification

### Current Flow (confusing)
```
1. Select scope (Project Venture / Personal Finance)
2. Select type (changes based on scope)
3. Fill fields
4. If project expense: configure splits
```

### Recommended Flow
```
1. Select category (top-level, always visible):
   ┌──────────────────────────────────────────┐
   │ 💰 Venture Revenue    │ 💸 Venture Expense │
   │ 🤝 Shared Expense     │ 💰 Founder Funding  │
   │ 💳 Founder Payment    │ 👤 Personal Finance  │
   └──────────────────────────────────────────┘

2. Context-specific fields appear based on category:
   
   Venture Revenue:
     Amount, Received From, Project, Description, Date
   
   Venture Expense (solo):
     Amount, Paid By, Category, Project, Description, Date
   
   Shared Expense:
     Amount, Paid By, Participants, Split Method, Category, Project, Description, Date
   
   Founder Funding:
     Amount, Contributed By, Project, Description, Date
   
   Founder Payment:
     Amount, Paid To, Type (Salary/Withdrawal), Period, Project, Description, Date
   
   Personal Finance (sub-selector):
     → Personal Income: Amount, Category, Description, Date
     → Personal Expense: Amount, Category, Description, Date
     → Personal Transfer: Amount, To Whom, Description, Date
```

### Field Mappings to Current Schema

| Quick Add Category | `type` | `scope` | `paid_by` | `split_mode` | `paid_to` (new) |
|-------------------|--------|---------|-----------|-------------|-----------------|
| Venture Revenue | `income` | `project` | sender/customer | NULL | depositing founder |
| Venture Expense | `expense` | `project` | payer | NULL | NULL |
| Shared Expense | `expense` | `project` | payer | equal/%/shares/exact | NULL |
| Founder Funding | `funding` | `project` | contributor | NULL | NULL |
| Founder Payment | `expense` | `project` | NULL (venture) | NULL | receiving founder |
| Personal Income | `income` | `personal` | current user | NULL | NULL |
| Personal Expense | `expense` | `personal` | current user | NULL | NULL |
| Transfer | `transfer` | `personal` | sender | NULL | recipient |

---

## 17. Reports Redesign Specification

### Current Reports (3 tabs)

1. **Financial Overview**: 4 metric cards (Available Cash, Monthly Burn, Total Income, Founder Funding) — same issues as dashboard.
2. **Zoho & Accounting Exports**: Export center + CSV/Excel/PDF downloads + export history table.
3. **Founder Settlements**: Per-founder fair-share calculation + settlement audit trail.

### Recommended Reports (keep 3 tabs, redesign content)

1. **Venture Overview**:
   - Venture Position over time (monthly)
   - Revenue vs Expenses (6-month trend)
   - Expenses by category (pie/bar)
   - Expenses by project
   - Founder funding history
   - Export buttons

2. **Founder Activity**:
   - Current balances (net owed/owing per founder)
   - Simplified settlement recommendations
   - Settlement history (all settlements, with reversal status)
   - Per-founder: contribution total, compensation total, expenses paid, net position

3. **Exports**:
   - Standard CSV (ledger dump)
   - Excel workbook (7 tabs)
   - Investor PDF (financial statement)
   - Zoho Books CSV (pre-formatted with account mappings)
   - Export history log

### Data Currently Missing for Reports
- Monthly aggregation (all calculations are all-time)
- Revenue by customer/source (no `customer` field)
- Compensation by type (salary vs bonus vs withdrawal — no distinction in schema)
- Actual cash account tracking (inflows - outflows only)
- Budget/target data (no budget model)

---

## 18. Account/Cash Model Recommendation

### Current: No account model
Foundry computes `funding + income - expense` across all time. No concept of:
- Which account money is in
- When money was actually received
- When money was actually paid
- Receivables/payables

### Recommended: Optional `account` field (Phase 2-3)
```sql
ALTER TABLE public.transactions
  ADD COLUMN account text; -- "Venture Bank", "Arron Personal", "Sivek Personal"
```

This is OPTIONAL. If NULL, the transaction is unallocated. If set, it enables basic account tracking:
- "Venture Bank" balance
- Per-founder held venture funds
- Transfer between accounts

Do NOT implement this in Phase 1. It adds complexity without immediate user value.

---

## 19. Database Changes Required

### Phase 1 (immediate — zero schema changes)
- None. Use existing `type` + `scope` + `split_mode` to derive transaction category in UI.
- `paid_by` currently works for funding (contributor) and expenses (payer). For compensation/withdrawal, use a convention: `paid_by = recipient`, category = "Salary" or "Withdrawal".

### Phase 2 (schema addition)
```sql
ALTER TABLE public.transactions
  ADD COLUMN paid_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
```
This distinguishes "who paid" (payer for expenses, contributor for funding) from "who received" (compensation recipient, revenue depositor).

### Phase 3 (future)
- Monthly aggregation views
- Budget tables
- Account tracking
- Customer/source tracking

---

## 20. RPC/Function Changes Required

### Phase 1
- No RPC changes needed. All calculations use existing `type`, `scope`, `split_mode` fields.

### Phase 2
- Update `FinancialEngine.calculateMetrics` to separate venture vs personal
- Add `calculateMonthlyMetrics(transactions, months)` for time-based reporting
- Update `calculateDebts` to exclude non-expense project transactions

### Phase 3
- New RPCs for account transfers, monthly rollups

---

## 21. RLS/Security Considerations

No changes needed to current RLS:
- `scope='personal'` restricted to `paid_by` ✅
- `scope='project'` restricted to org members ✅
- Settlements: INSERT by non-viewers, SELECT by org members, UPDATE revoked ✅
- Transaction DELETE: blocked if settlements exist ✅

---

## 22. Migration Strategy

### For Phase 1 (no schema changes)
- All changes are in UI code only (Quick Add, Dashboard, Ledger, Reports)
- No data migration needed
- Existing transactions continue to work with same semantics
- Backward compatible

### For Phase 2 (`paid_to` column)
- Add column with `DEFAULT NULL` (safe, no data change)
- Map existing transactions: for `type=expense, scope=project, category LIKE '%salary%'`, set `paid_to = paid_by`
- No existing data loss

---

## 23. Backward Compatibility

All existing transactions continue to work:
- `type=expense` with `split_mode IS NOT NULL` → "Shared Expense" (current behavior preserved)
- `type=expense` with `split_mode IS NULL` → "Venture Expense" (new interpretation)
- `type=income, scope=project` → "Venture Revenue"
- `type=income, scope=personal` → "Personal Income"
- `type=funding` → "Founder Funding"
- `type=transfer` → "Transfer"

The UI maps these combinations to the new Quick Add categories. Old transactions render with the new card styles. No data migration needed.

---

## 24. Recommended Implementation Phases

### Phase 1 — UI Reorganization (no schema changes)
1. Redesign Quick Add with new category selector
2. Redesign transaction ledger cards
3. Redesign dashboard metrics
4. Update FinancialEngine.calculateMetrics to filter by scope
5. Add "This Month" filtering for burn rate
6. Remove "Synced" badge, "Pending Splits" duplicate card

### Phase 2 — Founder Payments
1. Add `paid_to` column to transactions
2. Add "Founder Payment" category to Quick Add
3. Update transaction detail modal for compensation display
4. Update reports for compensation tracking

### Phase 3 — Accounts & Reporting
1. Add optional `account` field
2. Monthly aggregation views
3. Cash flow reports
4. Budget tracking
5. Runway calculator

---

## FINANCE MODEL VERDICT

### What is correct today
- Settlement engine: accurate, authoritative, immutability enforced ✅
- Split modes: all 4 work correctly with rounding ✅
- RLS: personal isolation, org membership, viewer protection ✅
- Concurrency: FOR UPDATE locking prevents race conditions ✅
- Debt graph: greedy matching algorithm correct ✅
- Balance calculations: accurate (when scope-filtered) ✅

### What is incorrect today
- "Available Cash" is not cash — it's all-time net position ❌
- "Monthly Burn" is not monthly — it's total expenses ❌
- Personal income leaks into venture metrics ❌
- Non-split transactions create split rows (data model leak) ❌
- Dashboard duplicates balance information 3 times ❌
- Founder compensation/withdrawal not distinguishable from expenses ❌
- Transaction cards show irrelevant technical details ❌

### What must change (Phase 1)
1. Filter metrics by `scope='project'`
2. Rename "Available Cash" → "Venture Position"
3. Fix "Monthly Burn" to actually be monthly
4. Remove duplicate "Pending Splits" card
5. Redesign Quick Add categories
6. Redesign transaction ledger cards
7. Remove "Synced" badge from non-calendar transactions

### What can remain
- All RPCs, triggers, RLS policies
- Settlement flow (SettleUpPanel, SplitSettlements)
- Split mode calculations
- Simplified debt graph
- Export functionality
- Project cost distribution

### What should be deferred (Phase 2-3)
- `paid_to` column / compensation model
- Account tracking
- Monthly aggregation
- Budgets
- Revenue-by-customer tracking
