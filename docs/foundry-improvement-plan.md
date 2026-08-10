# Foundry — Phased Improvement Plan

**Date:** 2026-08-10
**Basis:** `docs/foundry-complete-product-audit.md` (companion audit).
**Guiding principles (fixed, per product owner):**
- **Settlement model is non-negotiable:** Transaction → split obligation → outstanding amount → user taps **Pay** (opens UPI deep link only) → user *separately confirms* → a **settlement record** is created → outstanding becomes zero. The **original transaction and split are immutable** — a settlement is never expressed as `split.status = 'paid'`.
- **Real Supabase only** — no mock/demo/localStorage data layer, no "Alex Founder"/"DailyUsable"/"Enfono" seeds, no `usr_`/`org_` placeholder prefixes.
- **Minimal schema migration** — inspect `supabase/schema.sql` first; never duplicate a table/column/function/RPC.
- **Audit → Plan → Implement → Verify** — each phase verifies with `npx tsc --noEmit`, `npm run lint`, `npm run build`, then a local prod build smoke test.
- All schema work is delivered as a single new migration the user applies to Supabase (schema.sql/migration.sql are not auto-executed).

---

## PHASE 1 — Critical Bugs (no schema changes)

**Goal:** fix the highest-impact bugs; make the app render as designed.

### 1.1 Design tokens compile (CRITICAL)
- `app/globals.css`: add `@custom-variant dark (&:where(.dark, .dark *));` and an `@theme` block mapping `--color-*` tokens to the existing CSS variables (`background, foreground, surface, surface-muted, surface-elevated, card, card-foreground, border, border-subtle, primary, primary-foreground, secondary, secondary-foreground, muted, muted-foreground, accent, accent-foreground, success, warning, destructive, destructive-foreground, info, input, ring`).
- `tailwind.config.ts`: remove the dead `theme.extend.colors`, `borderRadius` (which maps to an undefined `--radius`), and `darkMode: "class"` (superseded by `@custom-variant dark`); keep `content` + animation keyframes.
- **Verify:** `npm run build`; grep compiled CSS for `.bg-primary`, `.text-primary`, `.bg-surface`, `.text-muted-foreground`, `.border-border`, `.text-foreground`, `.dark\:bg-...` under a `.dark` selector.

### 1.2 Project URL fallback (CRITICAL)
- `app/(dashboard)/projects/[id]/page.tsx:39`: remove `|| projects[0]`. If `!project`, render a "Project not found" state with a back link; guard every use of `project` (finance sums, tab rendering).

### 1.3 ⌘K toggle (HIGH)
- `components/command-menu.tsx:17-31`: replace the both-branches-`onClose()` handler with a single parent-owned toggle callback; keep Escape-to-close; prevent the handler from re-entering on held keys.

### 1.4 Notes staleness (HIGH)
- `features/shared/hooks/use-org-data.ts:213`: change `useNotes` key to `["notes", orgId ?? "none", projectId ?? "none"]` (org-aware) so `invalidateOrg`'s `["notes", orgId]` prefix invalidation hits it.

### 1.5 Fake Google Calendar (CRITICAL)
- Delete `app/api/integrations/google-calendar/route.ts` stub.
- Settings Integrations tab: remove the fake "connected/synced" toggle. Present an honest, non-functional "Google Calendar — coming soon" placeholder (no fabricated success state). Remove the full-access-token-in-URL flow.

### 1.6 Calendar timezone (HIGH)
- `features/calendar/components/event-drawer.tsx:38-49`: stop double-converting. Treat event times as **local wall-clock** consistently: send `start_time`/`end_time` as `YYYY-MM-DDTHH:mm` (no `toISOString` conversion, no `timezone: "UTC"` label), and render by parsing as local. Keep `all_day` behavior sane. (No schema change needed — existing `timestamptz` values are already UTC ISO; display path change only.)

### 1.7 Focus visibility (MEDIUM)
- `components/navbar.tsx:57,69,80`: replace bare `focus:outline-none` with `focus-visible:ring-2 ring-primary` equivalents; add `aria-label` where icon-only.

**Phase 1 exit criteria:** build green; compiled CSS contains token utilities; production-grade login + dashboard render with visible active states; `projects/[id]` bad URL shows not-found; notes update instantly; no Google Calendar stub exists.

---

## PHASE 2 — Settlements & Payments (UPI)

**Goal:** a real, auditable settlement flow on top of immutable transactions.

### 2.1 Minimal migration (user applies to Supabase)
> **2026-08-10 correction:** the earlier draft below referenced `s.user_id` in
> `split_balances`, but `transaction_splits` has **no** `user_id` column — it has
> `profile_id` (FK to `profiles.id`). Production failed with `ERROR: 42703: column
> s.user_id does not exist`. The view was fixed to select `s.profile_id` (debtor)
> and join `transactions` for `t.organization_id` (org) and `t.paid_by` (creditor);
> it is applied via `drop view` + `create view` (the column set changed, so
> `create or replace` would error). Column naming in this block is final
> (`organization_id`, indexes `idx_settlements_org`/`idx_settlements_split`).

The single source of truth is `supabase/migrations/20260810_settlements.sql`
(idempotent). It applies (do not re-run the obsolete draft below):

```sql
alter table public.profiles add column if not exists upi_id text;

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  split_id uuid not null references public.transaction_splits(id) on delete cascade,
  payer_user_id uuid references public.profiles(id) on delete set null,
  payee_user_id uuid references public.profiles(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'upi' check (method in ('upi','cash','bank','other')),
  upi_txn_ref text,
  status text not null default 'confirmed' check (status in ('pending','confirmed','failed')),
  marked_by uuid references public.profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_settlements_org on public.settlements (organization_id);
create index if not exists idx_settlements_split on public.settlements (split_id);

-- outstanding balance view (security_invoker so RLS applies). NOTE: use drop +
-- create, NOT create-or-replace, because the old broken view has a different
-- column set. transaction_splits.profile_id = debtor; transactions.paid_by =
-- creditor; organization comes from transactions.organization_id.
drop view if exists public.split_balances;
create view public.split_balances
  with (security_invoker = true) as
select
  s.id as split_id,
  s.transaction_id,
  t.organization_id,
  t.paid_by,
  s.profile_id,
  s.amount,
  coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) as settled_amount,
  s.amount - coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) as outstanding,
  (coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) >= s.amount) as is_settled
from public.transaction_splits s
join public.transactions t on t.id = s.transaction_id
left join public.settlements st on st.split_id = s.id
group by s.id, s.transaction_id, t.organization_id, t.paid_by, s.profile_id, s.amount;

alter table public.settlements enable row level security;
create policy "Settlements: select org member"
  on public.settlements for select to authenticated
  using (public.is_org_member(organization_id));
create policy "Settlements: insert non-viewer"
  on public.settlements for insert to authenticated
  with check (
    public.is_org_member(organization_id)
    and public.is_org_viewer(organization_id) = false
    and exists (select 1 from public.transactions t
      where t.id = public.settlements.transaction_id
        and t.organization_id = public.settlements.organization_id)
    and exists (select 1 from public.transaction_splits sp
      where sp.id = public.settlements.split_id
        and sp.transaction_id = public.settlements.transaction_id)
  );
-- No update/delete policies: settlements are append-only audit records.
grant select on public.split_balances to authenticated;
```

### 2.2 Data layer (`lib/data.ts` + types)
- `Settlement` type; `getSettlements(orgId)`; `createSettlement(input)` (single insert, `status: "confirmed"`); `updateProfileUpi(userId, upiId)`. (The `split_balances` view exists in the DB for SQL-level outstanding, but the app computes balances in the financial engine from `getTransactions` + `getSettlements` — no `getSplitBalances`/`getOutstandingSummary` client API is used.)
- `updateProfileUpi(userId, upiId)`.

### 2.3 Financial engine (`lib/financial-engine.ts`)
- `calculateDebts` (64-121): subtract confirmed settlements from each split's amount before netting. `calculateFounderSettlementSummaries`: base on `outstanding`/`is_settled`, not raw split status.

### 2.4 Transactions UI
- Per split row show `status` now derived from balances: **Owed to you / You owe** chip + amount; when outstanding > 0 show two actions:
  - **Pay** → constructs `upi://pay?pa=<payee upi_id>&pn=<name>&am=<outstanding>&tn=<txn note>`; opens deep link (copy UPI string fallback on desktop). **Does not write anything.**
  - **Mark as Paid** → `ConfirmDialog` ("Did you pay ₹X to Y? This records a settlement and cannot be undone.") → `createSettlement` mutation → list refreshes → row shows **Settled ✓** with `marked_at`.
- Original transaction/split rows are never mutated.

### 2.5 Settings — Profile tab
- UPI ID input (validated `user@bank` format) + Save; shown in member list and Pay targets.

**Phase 2 exit criteria:** split rows show accurate outstanding; Pay opens the correct UPI link; Mark-as-Paid writes a settlement and flips the row to Settled without touching the transaction; `calculateDebts` ignores settled amounts; UPI ID persists in profiles.

---

## PHASE 3 — Tasks & Subtasks

- **Schema:** `tasks` add `parent_id uuid references public.tasks(id) on delete cascade` (indexed). No new table (self-referencing). Group by org, no project split needed.
- **Types/hooks:** `Task` gains `parent_id`, `subtask_count`, `subtasks_done`; fetch all org tasks once and tree-join client-side (recursion-safe); extend `CreateTaskInput`/`UpdateTaskInput`.
- **UI (TaskDrawer):** subtask list per task — add-subtask input, toggle done, delete; progress (`2/5 subtasks`); parent-task selector reuses existing parent select.
- **Project Tasks tab:** show subtask roll-up on each task row; completing all subtasks marks parent todo→in-progress→done affordance.
- **Verify:** create → edit → toggle subtasks → delete; tree renders without cycles (reject choosing a descendant as parent).

---

## PHASE 4 — Notes & Planning

- Notes CRUD already exists (staleness fixed in Phase 1.4). Complete the gaps:
  - Note editor: full content textarea, updated-at display, markdown-light rendering if trivially available (keep scope minimal).
  - Notes tab on project detail: empty state ("Add your first note") + error+retry; wire delete confirmation (already present via ConfirmDialog).
  - **Planning (dashboard):** if cheap, add an org "planning" strip — upcoming 5 calendar events + open tasks count + unpaid outstanding summary, all from existing queries (no new schema).

---

## PHASE 5 — UI State Consistency

- Post Phase 1, sweep every screen for active/hover/pressed/selected/focus states now that tokens render:
  - Nav + dock active items; onboarding step indicator; transactions filter tabs; project detail 5 tabs; settings 6 tabs; calendar day selection.
  - Standardize `focus-visible:ring-2 ring-primary` on all interactive controls.
- Loading: swap invisible skeletons for token-based ones (`bg-surface-muted` now visible) with pulse.
- Empty states: Dashboard ("Log your first transaction"), Transactions, Projects, Calendar, project tabs (per-audit §5.2).
- Error states: TanStack Query `isError` → inline error card + Retry button on Dashboard, Transactions, Projects, Calendar, Project detail.

---

## PHASE 6 — Responsive & Modals

- `NoteEditorModal`: `max-h-[85vh] overflow-y-auto` (content no longer escapes).
- Quick-add sheet: near-full-screen on mobile (`max-h-[92vh]` → full with inner scroll), keep `92vh`/dialog on desktop.
- Focus traps for command menu + quick-add + note modal (Escape already partly handled).
- Tables (`overflow-x-auto`) on Transactions/Settings-Team at small widths; forms single-column below `sm`.
- Calendar month grid + event drawer mobile polish; dock safe-area padding.

---

## PHASE 7 — Final QA

- `npx tsc --noEmit && npm run lint && npm run build` clean.
- Local prod build (`npm start`) + headless Chrome smoke: `/login`, `/` (dashboard with active states), `/transactions`, `/projects`, `/projects/<id>`, `/calendar`, `/settings` — zero console errors.
- Settlement end-to-end (two users in an org): create expense → splits visible → Pay opens UPI link → Mark as Paid → Settled ✓ → financial engine shows net zero.
- **User manual verification (cannot automate here):** real-browser Google OAuth on production; UPI deep link on a phone. (Phase-2 migration applied to Supabase 2026-08-10 — view confirmed fixed.)

---

## Deliverables checklist

| # | Deliverable | Status |
|---|---|---|
| 1 | `docs/foundry-complete-product-audit.md` | Done |
| 2 | `docs/foundry-improvement-plan.md` | Done |
| 3 | Phase 1 — Critical bugs | Done (verified: tsc/lint/build green) |
| 4 | `supabase/migrations/20260810_settlements.sql` | Applied to production 2026-08-10; prod view confirmed fixed (`s.profile_id`, no `user_id`) |
| 5 | Phase 2 — Settlements & UPI | Done (verified) |
| 6 | Phase 3 — Tasks & subtasks | Done (verified) |
| 7 | Phase 4 — Notes & planning | Done (verified) |
| 8 | Phase 5 — UI state consistency | Done (verified) |
| 9 | Phase 6 — Responsive & modals | Done (verified) |
| 10 | Phase 7 — Final QA | Done (tsc/lint/build clean; all 10 audit/smoke scripts re-ran green after prod fix; dead `SUPABASE_SERVICE_ROLE_KEY` ref removed from lib/env.ts; only live-credential middleware test + manual OAuth/UPI items outstanding) |
