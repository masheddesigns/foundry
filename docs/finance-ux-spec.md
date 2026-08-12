# Foundry Finance UX Specification

## Information Architecture

```
Foundry App
├── Dashboard (Home)
│   ├── Venture Overview (metrics)
│   ├── Spread Balances (SettleUpPanel)
│   ├── Planning Strip (events, tasks, outstanding)
│   ├── Cost Distribution (project bars)
│   └── Recent Activity
├── Transactions
│   ├── Transaction Card List
│   ├── Transaction Detail Modal
│   ├── SplitSettlements (per-card)
│   └── Quick Add Sheet
├── Reports
│   ├── Venture Overview
│   ├── Founder Activity
│   └── Exports
├── Projects
│   ├── Project List
│   └── Project Detail (finance, tasks, notes)
├── Planning
│   ├── Timeline (all)
│   ├── Events
│   ├── Tasks
│   └── Notes
└── Settings
    ├── Account & Profile
    ├── Organization & Team
    ├── Categories
    ├── Integrations
    └── Danger Zone
```

---

## Screen-by-Screen UX

### 1. Dashboard (Home)

**Venture Overview Cards** (2×2 grid on desktop, 2×2 on mobile)

```
┌─────────────────────┐  ┌─────────────────────┐
│ Venture Position     │  │ This Month           │
│ ₹1,50,000            │  │ ₹45,000 Expenses     │
│ Funding + Revenue    │  │ ₹12,000 Revenue      │
│ - Expenses           │  │ ₹33,000 Net Burn     │
└─────────────────────┘  └─────────────────────┘
┌─────────────────────┐  ┌─────────────────────┐
│ Founder Funding      │  │ Outstanding Shared   │
│ ₹2,50,000 Total      │  │ ₹3,000 You Owe       │
│ ₹1,00,000 Arron      │  │ ₹5,000 Owed to You   │
│ ₹1,50,000 Sivek      │  │                      │
└─────────────────────┘  └─────────────────────┘
```

**Spread Balances Card** (SettleUpPanel — already implemented)

Shows "YOU OWE" and "OWED TO YOU" sections. Each row: person name, amount, expense count, action button.

**Empty state**: "All settled up. No outstanding balances."

**Action**: Click "Settle Up" → confirmation dialog shows constituent expenses.

---

### 2. Transactions (Ledger)

**Filter Bar**
```
[🔍 Search...]  [All | Project | Personal]  [All Types | Expense | Revenue | Funding]
```

**Transaction Cards** — color-coded by type

```
Shared Expense (rose left-border):
┌──────────────────────────────────────────────────────┐
│ ₹3,000                            [Expense] [3 dots] │
│ AWS Cloud Infrastructure                              │
│ Paid by Arron · Aug 11, 2026 · Project: drfth        │
│ Split: Arron ₹1,500, Sivek ₹1,500                     │
│ Sivek owes ₹1,500 · [Mark as Paid]                    │
└──────────────────────────────────────────────────────┘

Venture Revenue (emerald left-border):
┌──────────────────────────────────────────────────────┐
│ +₹1,00,000                        [Revenue] [3 dots] │
│ Client X — Project A                                 │
│ Received by Arron · Aug 10, 2026                      │
└──────────────────────────────────────────────────────┘

Founder Funding (purple left-border):
┌──────────────────────────────────────────────────────┐
│ +₹50,000                           [Funding] [3 dots] │
│ Venture Contribution                                  │
│ Contributed by Sivek · Aug 9, 2026                    │
└──────────────────────────────────────────────────────┘

Founder Payment (amber left-border):
┌──────────────────────────────────────────────────────┐
│ ₹30,000                             [Salary] [3 dots] │
│ August 2026 Compensation                              │
│ Paid to Sivek · Aug 1, 2026                           │
└──────────────────────────────────────────────────────┘

Personal Expense (muted left-border):
┌──────────────────────────────────────────────────────┐
│ ₹500                           [Personal] [3 dots]   │
│ Groceries                                             │
│ Aug 8, 2026                                           │
└──────────────────────────────────────────────────────┘
```

**Context menu** (3 dots):
- View Details → opens Transaction Detail Modal
- Edit → opens Quick Add in edit mode
- Delete → confirmation dialog (blocked if settlements exist)

**Empty state**: "No transactions yet. Start by recording your first expense or contribution."

**Loading state**: Skeleton cards with pulse animation.

---

### 3. Transaction Detail Modal

Opens when clicking a transaction card or "View Details."

**Header**: Type badge + amount + date.
**Amount Banner**: Large formatted amount with +/- prefix, "Paid by X" subtitle.
**Metadata**: Category, project, split mode (if shared), payment method.
**Split Breakdown** (if shared):
  - Per participant: name, share amount, settled amount, outstanding.
  - Payer row: "Own share" badge.
  - Other rows: "Settled" badge or outstanding balance.

**Settlement History** (if any):
  - Each settlement: date, payer → payee, amount, method.
  - Confirmed settlements: "Reverse" button.
  - Reversed settlements: "Reversed on [date]" with reason.

**Footer** (non-viewer):
  - Edit button
  - Delete button (disabled if settlements exist, with tooltip)

---

### 4. Quick Add Sheet

**Bottom sheet** on mobile, **centered modal** on desktop.

**Step 1 — Category Selector** (always visible):

```
┌──────────────┬──────────────┬──────────────┐
│ 💰 Revenue   │ 💸 Expense   │ 🤝 Shared    │
├──────────────┼──────────────┼──────────────┤
│ 💸 Funding   │ 💳 Payment   │ 👤 Personal  │
└──────────────┴──────────────┴──────────────┘
```

**Step 2 — Context-Specific Fields**

**Revenue form:**
- Amount (required)
- Received From (text, optional)
- Project (dropdown, optional)
- Received Into (select: "Venture Account" or founder name)
- Date (defaults to today)
- Description (text, optional)

**Solo Expense form:**
- Amount (required)
- Category (dropdown from org categories)
- Paid By (select: org member)
- Project (dropdown, optional)
- Date (defaults to today)
- Description (text, optional)

**Shared Expense form** (expands split editor):
- Amount (required)
- Category (dropdown)
- Paid By (select: org member, shown as "Payer" badge on their split row)
- Participants (checkboxes per org member, at least 1 other)
- Split Method (tabs: Equal / Percentage / Shares / Exact)
- Split Editor (per-participant rows with calculated amounts)
- Project (dropdown, optional)
- Date
- Description

**Founder Funding form:**
- Amount (required)
- Contributed By (select: org member)
- Project (dropdown, optional)
- Date
- Description

**Founder Payment form:**
- Amount (required)
- Paid To (select: org member)
- Type (Salary / Withdrawal / Bonus)
- Period (text: "August 2026")
- Project (dropdown, optional)
- Date
- Description

**Personal Finance sub-selector:**
- Personal Income: Amount, Category, Date, Description
- Personal Expense: Amount, Category, Date, Description
- Transfer: Amount, To Whom, Date, Description

**Validation & Error States:**
- Missing required fields → red border + "Required" label
- Split sum ≠ total → error banner "Splits must add up to ₹X,XXX.XX"
- Percentage ≠ 100 → error banner "Percentages must sum to 100%"
- Negative shares → not allowed (min=1 enforced)
- Save button disabled until all validation passes

**Success**: Sheet closes, transaction appears in ledger, balances update.

**Failure**: Error message banner at top of form.

---

### 5. Settlement Flows

**Flow A — "Settle Up" (debtor perspective)**

```
Dashboard → Spread Balances → "Sivek, you owe Arron ₹1,500 (2 expenses)"

Click [Settle Up] →

┌─────────────────────────────────────────┐
│ Settle up with Arron?                   │
│                                         │
│ This will mark 2 expenses as paid:      │
│   AWS Infrastructure      ₹1,000        │
│   Office Supplies            ₹500        │
│   ───────────────────────────────       │
│   Total                    ₹1,500        │
│                                         │
│ Settlement records are created against  │
│ the original transactions and cannot    │
│ be undone.                              │
│                                         │
│           [Cancel]    [Settle ₹1,500]   │
└─────────────────────────────────────────┘
```

After confirmation: balances update, settlements appear in transaction detail.

**Flow B — "Mark as Paid" (per-split, debtor perspective)**

```
Transaction card → SplitSettlements → "You owe ₹500" → [Mark as Paid]

Confirmation dialog:
"Did you pay ₹500 to Arron?
This records a settlement against the original transaction."

→ Creates settlement record.
```

**Flow C — "Mark as Received" (per-split, creditor perspective)**

```
Transaction card → SplitSettlements → "Sivek owes you ₹500" → [Mark as Received]

Confirmation dialog:
"Did Sivek pay you ₹500?
This records a settlement against the original transaction."

→ Creates settlement record.
```

**Flow D — Reversal (from Transaction Detail)**

```
Transaction Detail → Settlement History → [Reverse] (next to a confirmed settlement)

┌─────────────────────────────────────────┐
│ Reverse this settlement?                │
│                                         │
│ Sivek → Arron ₹500 on Aug 12            │
│                                         │
│ Reason (optional):                      │
│ [__________________________]            │
│                                         │
│ The settlement record will be preserved │
│ and the ₹500 will return to outstanding.│
│                                         │
│              [Cancel]  [Reverse ₹500]   │
└─────────────────────────────────────────┘
```

After reversal: settlement marked as reversed, balance returns.

---

### 6. Reports

**Tab 1 — Venture Overview**
- Monthly trend bar chart: Revenue vs Expenses (last 6 months)
- Expense breakdown by category (horizontal bars)
- Expense breakdown by project
- Founder funding contributions (per founder)
- Export buttons

**Tab 2 — Founder Activity**
- Current balances: per-founder net position
- Simplified settlement recommendations
- Settlement history table (all settlements, dates, amounts, reversal status, reasons)
- Contribution history per founder
- Compensation history per founder

**Tab 3 — Exports**
- Standard CSV
- Excel workbook (7 sheets)
- Investor PDF
- Zoho Books CSV
- Export history log

**Empty states**: "No data for this period", "No settlements recorded", "No exports yet"

---

## Terminology

| Current (Problematic) | Recommended |
|----------------------|-------------|
| Available Cash | Venture Position |
| Monthly Burn | This Month's Expenses |
| Total Income | Revenue + Funding |
| Pending Splits | [Removed — covered by Spread Balances] |
| Synced (badge) | [Removed — no sync exists] |
| Split (N members): EQUAL mode | "Split: Arron ₹1,500, Sivek ₹1,500" |
| Transaction type: "expense" | Shared Expense / Solo Expense |
| Transaction type: "income" | Revenue / Personal Income |
| Transaction type: "funding" | Founder Funding |
| Transaction type: "transfer" | Transfer |
| Scope: "project" | [Not shown to users — implied by category] |
| Scope: "personal" | Personal Finance section |

---

## Empty States

| Screen | Empty State |
|--------|-------------|
| Dashboard | "Welcome to Foundry! Start by adding your first transaction or inviting co-founders." |
| Transactions | Calendar icon + "No transactions yet. Tap + to record your first expense, revenue, or contribution." |
| Reports | Chart icon + "Add transactions to see your venture's financial reports." |
| Spread Balances | Green check + "All settled up. No outstanding balances with any co-founder." |
| Quick Add | Always shows category selector (no empty state — always available) |

---

## Error States

| Error | Message | Where |
|-------|---------|-------|
| Split sum ≠ total | "Splits must add up to ₹X,XXX to match the total amount." | Split editor |
| Percentage ≠ 100% | "Percentages must add up to 100%. Current: XX%." | Split editor |
| Negative shares | "Each participant must have at least 1 share." | Split editor |
| Settlement failed | "Could not record settlement. Please try again." | Toast/banner |
| Delete blocked | "This transaction has settlement history and cannot be deleted." | Confirmation dialog |
| Missing project (tasks only) | "Create a project first to add tasks." | Quick Add task form |
| Auth expired | "Your session has expired. Please log in again." | Full-page |

---

## Confirmation Dialogs

| Action | Title | Body | Confirm Label |
|--------|-------|------|---------------|
| Settle Up | "Settle up with [Name]?" | Shows constituent expenses + total. "Settlements cannot be undone." | "Settle ₹X,XXX" |
| Mark as Paid | "Confirm payment?" | "Did you pay ₹X to [Name]?" | "Yes, Mark as Paid" |
| Mark as Received | "Confirm receipt?" | "Did [Name] pay you ₹X?" | "Yes, Mark as Received" |
| Reverse Settlement | "Reverse this settlement?" | Shows settlement details. "The balance will return to outstanding." | "Reverse ₹X" |
| Delete Transaction | "Delete this transaction?" | "This cannot be undone." (Blocked if settlements exist) | "Delete" |
| Delete Organization | "Delete [Org]?" | "Permanently delete all data. Type the org name to confirm." | "Delete Organization" |

---

## Responsive/Mobile Considerations

### Bottom Sheet (mobile)
- Quick Add, task drawer, event drawer, note editor all use bottom sheet (`items-end justify-center` on mobile, `items-center` on desktop)
- `max-h-[85vh]` with `overflow-y-auto` for scrollable content
- Close button in top-right corner
- Backdrop dismiss (tap outside closes)

### Dashboard Cards (mobile)
- 2-column grid on mobile, 4-column on desktop
- Metric numbers use `truncate` for long currency values
- Planning strip stacks vertically on mobile

### Transaction Cards (mobile)
- Single column, full-width cards
- Amount right-aligned, metadata left-aligned
- Settlement controls wrap if needed
- Context menu accessible via 3-dots button

### Split Editor (mobile)
- Participant rows stack vertically
- Mode tabs scroll horizontally
- Amount preview updates in real-time
- "Splits don't match total" error at top

### Navigation (mobile)
- Bottom nav bar: Home, Projects, + (Quick Add), Planning, Reports
- Top nav: logo, org switcher, search, theme toggle, avatar
