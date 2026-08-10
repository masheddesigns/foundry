-- ============================================================================
-- FOUNDRY — 2026-08-10: Custom transaction categories
--
-- Org-scoped, data-driven categories (replaces the hard-coded dropdown).
--   * categories table (organization_id, name, type, icon, description)
--   * RLS mirrors the projects model: select = any member, insert/update =
--     non-viewer, delete = owner/admin
--   * default categories are seeded for every existing org, and
--     internal.create_organization_with_owner is recreated so newly created
--     orgs get the same defaults in the same transaction
--   * the table is added to supabase_realtime (guarded, idempotent) so a
--     category change syncs across accounts in realtime
--
-- Idempotent: safe to re-run.
-- ============================================================================

-- ─── Table ──────────────────────────────────────────────────────────────────
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income', 'funding', 'transfer')),
  icon text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name, type)
);

create index if not exists idx_categories_org on public.categories (organization_id);

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ─── RLS ────────────────────────────────────────────────────────────────────
alter table public.categories enable row level security;

drop policy if exists "Categories: select member" on public.categories;
create policy "Categories: select member"
  on public.categories for select to authenticated
  using (internal.is_org_member(organization_id));

drop policy if exists "Categories: insert non-viewer" on public.categories;
create policy "Categories: insert non-viewer"
  on public.categories for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

drop policy if exists "Categories: update non-viewer" on public.categories;
create policy "Categories: update non-viewer"
  on public.categories for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

drop policy if exists "Categories: delete owner/admin" on public.categories;
create policy "Categories: delete owner/admin"
  on public.categories for delete to authenticated
  using (internal.is_org_admin(organization_id));

-- ─── Grants (match the rest of the org tables) ──────────────────────────────
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.categories to service_role;

-- ─── Realtime publication ───────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;
end;
$$;

-- ─── Seed defaults for existing orgs ────────────────────────────────────────
insert into public.categories (organization_id, name, icon, description, type)
select o.id, c.name, c.icon, c.description, c.type
from public.organizations o
cross join (
  values
    ('Cloud Infrastructure', '☁️', 'Hosting, CDN, databases, compute', 'expense'),
    ('Software Subscriptions', '💻', 'SaaS and recurring software', 'expense'),
    ('Legal & Advisory', '⚖️', 'Legal, accounting, consulting', 'expense'),
    ('Marketing & Ads', '📣', 'Advertising and growth spend', 'expense'),
    ('Travel', '✈️', 'Flights, hotels, commuting', 'expense'),
    ('Food', '🍔', 'Meals and team food', 'expense'),
    ('Other Operating Expense', '📌', 'General operating costs', 'expense'),
    ('Revenue', '💵', 'Client and product revenue', 'income'),
    ('Salary', '💰', 'Compensation payouts', 'income'),
    ('Payouts', '💳', 'Vendor and partner payouts', 'income'),
    ('Angel Investment', '🚀', 'Angel and seed funding', 'funding'),
    ('Founder Funding', '💸', 'Founder capital injection', 'funding'),
    ('Grants', '🏆', 'Grants and non-dilutive funding', 'funding'),
    ('Internal Transfer', '🔄', 'Between accounts', 'transfer')
) as c(name, icon, description, type)
on conflict (organization_id, name, type) do nothing;

-- ─── Seed defaults for NEW orgs (same transaction as org creation) ──────────
create or replace function internal.create_organization_with_owner(
  p_name text,
  p_description text default null,
  p_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  org_id uuid;
  base_slug text;
  candidate_slug text;
begin
  if caller_id is null then
    raise exception 'Not authenticated';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Organization name is required';
  end if;

  base_slug := trim(both '-' from lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g')));
  if base_slug = '' then
    base_slug := 'workspace';
  end if;
  candidate_slug := base_slug;

  loop
    begin
      insert into public.organizations (name, slug, description, currency, created_by)
      values (trim(p_name), candidate_slug, nullif(trim(coalesce(p_description, '')), ''), coalesce(nullif(p_currency, ''), 'INR'), caller_id)
      returning id into org_id;
      exit;
    exception when unique_violation then
      candidate_slug := base_slug || '-' || substr(md5(random()::text), 1, 6);
    end;
  end loop;

  insert into public.organization_members (organization_id, user_id, role)
  values (org_id, caller_id, 'owner');

  insert into public.categories (organization_id, name, icon, description, type)
  values
    (org_id, 'Cloud Infrastructure', '☁️', 'Hosting, CDN, databases, compute', 'expense'),
    (org_id, 'Software Subscriptions', '💻', 'SaaS and recurring software', 'expense'),
    (org_id, 'Legal & Advisory', '⚖️', 'Legal, accounting, consulting', 'expense'),
    (org_id, 'Marketing & Ads', '📣', 'Advertising and growth spend', 'expense'),
    (org_id, 'Travel', '✈️', 'Flights, hotels, commuting', 'expense'),
    (org_id, 'Food', '🍔', 'Meals and team food', 'expense'),
    (org_id, 'Other Operating Expense', '📌', 'General operating costs', 'expense'),
    (org_id, 'Revenue', '💵', 'Client and product revenue', 'income'),
    (org_id, 'Salary', '💰', 'Compensation payouts', 'income'),
    (org_id, 'Payouts', '💳', 'Vendor and partner payouts', 'income'),
    (org_id, 'Angel Investment', '🚀', 'Angel and seed funding', 'funding'),
    (org_id, 'Founder Funding', '💸', 'Founder capital injection', 'funding'),
    (org_id, 'Grants', '🏆', 'Grants and non-dilutive funding', 'funding'),
    (org_id, 'Internal Transfer', '🔄', 'Between accounts', 'transfer');

  return org_id;
end;
$$;
