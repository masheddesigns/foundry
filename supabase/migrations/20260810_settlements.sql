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

create or replace view public.split_balances
  with (security_invoker = true) as
select
  s.id as split_id,
  s.transaction_id,
  s.user_id as profile_id,
  s.amount,
  coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) as settled_amount,
  s.amount - coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) as outstanding,
  (coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) >= s.amount) as is_settled
from public.transaction_splits s
left join public.settlements st on st.split_id = s.id
group by s.id, s.transaction_id, s.user_id, s.amount;

alter table public.settlements enable row level security;

drop policy if exists "Settlements: select org member" on public.settlements;
create policy "Settlements: select org member"
  on public.settlements for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Settlements: insert non-viewer" on public.settlements;
create policy "Settlements: insert non-viewer"
  on public.settlements for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

grant select on public.split_balances to authenticated;
