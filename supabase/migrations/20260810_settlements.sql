-- ============================================================================
-- FOUNDRY — 2026-08-10: Settlements & UPI payments
--
-- Applies against a database that already has the canonical schema.sql layout.
-- Everything is idempotent (IF NOT EXISTS / drop-if-exists) so it can be re-run.
--
-- Applies:
--   1. profiles.upi_id column
--   2. settlements table (append-only settlement/audit records)
--   3. split_balances view (outstanding per split, RLS-aware)
--   4. RLS + policies (org-scoped; insert by non-viewers only)
-- ============================================================================

alter table public.profiles add column if not exists upi_id text;

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  split_id uuid not null references public.transaction_splits(id) on delete cascade,
  payer_user_id uuid references public.profiles(id) on delete set null,
  payee_user_id uuid references public.profiles(id) on delete set null,
  amount numeric(14, 2) not null check (amount > 0),
  method text not null default 'upi' check (method in ('upi', 'cash', 'bank', 'other')),
  upi_txn_ref text,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'failed')),
  marked_by uuid references public.profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_settlements_org on public.settlements (organization_id);
create index if not exists idx_settlements_split on public.settlements (split_id);

-- Grants (match the rest of the org tables).
grant select, insert, update, delete on public.settlements to authenticated;
grant select, insert, update, delete on public.settlements to service_role;

-- split_balances: drop + create (not create-or-replace) because the previous
-- (broken) definition exposed a different column set — a column rename in
-- CREATE OR REPLACE VIEW errors out. transaction_splits.profile_id is the
-- split member (debtor); transactions.paid_by is the creditor; the org is
-- sourced from transactions.organization_id (real column, not user_id).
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

drop policy if exists "Settlements: select org member" on public.settlements;
create policy "Settlements: select org member"
  on public.settlements for select to authenticated
  using (public.is_org_member(organization_id));

-- Insert is restricted to org members who are not viewers, AND the referenced
-- transaction/split must belong to the same organization as the settlement.
-- RLS on transactions/transaction_splits already blocks cross-org reads, so a
-- member of org A cannot attach a settlement to org B's transaction.
drop policy if exists "Settlements: insert non-viewer" on public.settlements;
create policy "Settlements: insert non-viewer"
  on public.settlements for insert to authenticated
  with check (
    public.is_org_member(organization_id)
    and public.is_org_viewer(organization_id) = false
    and exists (
      select 1 from public.transactions t
      where t.id = public.settlements.transaction_id
        and t.organization_id = public.settlements.organization_id
    )
    and exists (
      select 1 from public.transaction_splits sp
      where sp.id = public.settlements.split_id
        and sp.transaction_id = public.settlements.transaction_id
    )
  );

grant select on public.split_balances to authenticated;
