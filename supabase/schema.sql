-- FOUNDRY PHASE 7 DATABASE SCHEMA, FUNCTIONS & ENFORCED RLS POLICIES

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Profiles Table (Users)
create table if not exists public.profiles (
  id text primary key,
  name text not null,
  email text not null unique,
  avatar text,
  phone text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Organizations Table
create table if not exists public.organizations (
  id text primary key,
  name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  currency text default 'INR',
  created_by text references public.profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. Organization Memberships
create table if not exists public.organization_members (
  id text primary key,
  organization_id text references public.organizations(id) on delete cascade not null,
  user_id text references public.profiles(id) on delete cascade not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'pending')),
  joined_at timestamptz default now(),
  created_at timestamptz default now(),
  unique (organization_id, user_id)
);

-- 4. Organization Invitations
create table if not exists public.organization_invites (
  id text primary key,
  organization_id text references public.organizations(id) on delete cascade not null,
  email text not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  token text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  invited_by text references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz default now()
);

alter table public.organization_invites add column if not exists revoked_at timestamptz;

-- 5. Projects Table (Supports Archiving & Lifecycle)
create table if not exists public.projects (
  id text primary key,
  organization_id text references public.organizations(id) on delete cascade not null,
  name text not null,
  emoji text default '🚀',
  color text default '#3b82f6',
  is_active boolean default true,
  is_archived boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 6. Transactions Table
create table if not exists public.transactions (
  id text primary key,
  organization_id text references public.organizations(id) on delete cascade not null,
  type text not null check (type in ('income', 'expense', 'funding', 'transfer')),
  project_id text references public.projects(id) on delete set null,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text default 'INR',
  category text not null,
  description text,
  paid_by text references public.profiles(id),
  payment_method text default 'card',
  receipt text,
  sync_state text default 'synced' check (sync_state in ('synced', 'pending_sync', 'offline', 'sync_failed')),
  transaction_date timestamptz not null default now(),
  created_by text references public.profiles(id),
  updated_by text references public.profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 7. Transaction Splits Table (Normalized 1:N)
create table if not exists public.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id) on delete cascade not null,
  profile_id uuid references public.profiles(id) on delete cascade not null,
  amount numeric(12, 2) not null check (amount >= 0),
  percentage numeric(5, 2),
  is_settled boolean default false,
  created_at timestamptz default now()
);

-- 8. Project Notes Table
create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  project_id uuid references public.projects(id) on delete cascade not null,
  author_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  content text default '',
  updated_by uuid references public.profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 9. Project Tasks Table
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  project_id uuid references public.projects(id) on delete cascade not null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id),
  due_date timestamptz,
  completed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 10. Calendar Events Table
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null not null,
  title text not null,
  description text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  timezone text default 'UTC',
  location text,
  google_calendar_id text,
  google_event_id text,
  sync_status text default 'not_synced' check (sync_status in ('synced', 'pending_sync', 'not_synced', 'sync_error')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 11. User Google Calendar Integrations Table
create table if not exists public.calendar_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null unique,
  provider text not null default 'google',
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  is_connected boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 12. Zoho Books Account Mappings Table
create table if not exists public.account_mappings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  category text not null,
  zoho_account text not null,
  payment_method text,
  zoho_payment_account text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (organization_id, category)
);

-- 13. Financial Export Batches Table
create table if not exists public.export_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  export_type text not null check (export_type in ('zoho_csv', 'standard_csv', 'excel', 'pdf', 'founder_settlements')),
  record_count integer not null check (record_count >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  downloaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 14. Activity Feed Table
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  project_id uuid references public.projects(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete cascade not null,
  type text not null,
  description text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

-- 15. Attachments Table
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  transaction_id uuid references public.transactions(id) on delete cascade,
  file_url text not null,
  file_name text not null,
  size integer not null,
  created_at timestamptz default now()
);

-- Indexing for Performance
create index if not exists idx_org_members_user on public.organization_members(user_id);
create index if not exists idx_org_members_org on public.organization_members(organization_id);
create index if not exists idx_projects_org on public.projects(organization_id);
create index if not exists idx_transactions_org on public.transactions(organization_id);
create index if not exists idx_attachments_org on public.attachments(organization_id);
create index if not exists idx_export_batches_org on public.export_batches(organization_id);
create index if not exists idx_account_mappings_org on public.account_mappings(organization_id);

-- Helper Security Functions (SECURITY INVOKER for clean security linter compliance)
drop function if exists public.is_org_member(text) cascade;
drop function if exists public.is_org_member(uuid) cascade;
drop function if exists public.get_user_org_role(text) cascade;
drop function if exists public.get_user_org_role(uuid) cascade;
drop function if exists public.delete_organization(text) cascade;
drop function if exists public.delete_organization(uuid) cascade;

create or replace function public.is_org_member(check_org_id text)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
begin
  return exists (
    select 1 from public.organization_members
    where organization_id::text = check_org_id::text
      and (user_id::text = auth.uid()::text or user_id::text = (select id::text from public.profiles where id::text = auth.uid()::text limit 1))
      and status = 'active'
  );
end;
$$;

create or replace function public.is_org_member(check_org_id uuid)
returns boolean
language sql
security invoker
set search_path = public
as $$
  select public.is_org_member(check_org_id::text);
$$;

create or replace function public.get_user_org_role(check_org_id text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  user_role text;
begin
  select role into user_role
  from public.organization_members
  where organization_id::text = check_org_id::text
    and (user_id::text = auth.uid()::text or user_id::text = (select id::text from public.profiles where id::text = auth.uid()::text limit 1))
    and status = 'active';
  return user_role;
end;
$$;

create or replace function public.get_user_org_role(check_org_id uuid)
returns text
language sql
security invoker
set search_path = public
as $$
  select public.get_user_org_role(check_org_id::text);
$$;

-- ATOMIC ORGANIZATION DELETION FUNCTION (Owner Secured)
create or replace function public.delete_organization(target_org_id text)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  caller_role text;
begin
  select public.get_user_org_role(target_org_id) into caller_role;
  if caller_role != 'owner' then
    raise exception 'Unauthorized: Only the organization owner can permanently delete an organization.';
  end if;

  delete from public.organizations where id::text = target_org_id::text;
  return true;
end;
$$;

-- Grant permissions for authenticated users
grant execute on function public.is_org_member(text) to authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.get_user_org_role(text) to authenticated;
grant execute on function public.get_user_org_role(uuid) to authenticated;
grant execute on function public.delete_organization(text) to authenticated;

-- Enable RLS Across All Tables
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invites enable row level security;
alter table public.projects enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_splits enable row level security;
alter table public.project_notes enable row level security;
alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;
alter table public.calendar_integrations enable row level security;
alter table public.account_mappings enable row level security;
alter table public.export_batches enable row level security;
alter table public.activity enable row level security;
alter table public.attachments enable row level security;

-- STRICT ADVERSARIAL RLS POLICIES (IDEMPOTENT)

-- STRICT ADVERSARIAL RLS POLICIES (IDEMPOTENT & LINTER COMPLIANT)

-- 1. Profiles
drop policy if exists "View shared profiles" on public.profiles;
create policy "View shared profiles" on public.profiles for select to authenticated using (
  id::text = auth.uid()::text or exists (
    select 1 from public.organization_members m1
    join public.organization_members m2 on m1.organization_id = m2.organization_id
    where m1.user_id::text = auth.uid()::text and m2.user_id::text = public.profiles.id::text
  )
);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (id::text = auth.uid()::text);

-- 2. Organizations
drop policy if exists "Org members select org" on public.organizations;
drop policy if exists "Authenticated insert org" on public.organizations;
drop policy if exists "Owners/Admins update org" on public.organizations;
drop policy if exists "Owners delete org" on public.organizations;

create policy "Org members select org" on public.organizations for select to authenticated using (created_by::text = auth.uid()::text or public.is_org_member(id));
create policy "Authenticated insert org" on public.organizations for insert to authenticated with check (created_by::text = auth.uid()::text);
create policy "Owners/Admins update org" on public.organizations for update to authenticated using (created_by::text = auth.uid()::text or public.get_user_org_role(id) in ('owner', 'admin'));
create policy "Owners delete org" on public.organizations for delete to authenticated using (created_by::text = auth.uid()::text or public.get_user_org_role(id) = 'owner');

-- 3. Organization Memberships (Self-join blocked; non-admin cannot elevate to owner)
drop policy if exists "Org members view members" on public.organization_members;
drop policy if exists "Owners/Admins manage members" on public.organization_members;
drop policy if exists "Users join org or manage members" on public.organization_members;
drop policy if exists "Users update members" on public.organization_members;
drop policy if exists "Members leave org" on public.organization_members;

create policy "Org members view members" on public.organization_members for select to authenticated using (user_id::text = auth.uid()::text or public.is_org_member(organization_id));
create policy "Owners/Admins manage members" on public.organization_members for insert to authenticated with check (public.get_user_org_role(organization_id) in ('owner', 'admin'));
create policy "Users update members" on public.organization_members for update to authenticated using (
  public.get_user_org_role(organization_id) = 'owner' or (
    public.get_user_org_role(organization_id) = 'admin' and role != 'owner'
  )
);
create policy "Members leave org" on public.organization_members for delete to authenticated using (user_id::text = auth.uid()::text or public.get_user_org_role(organization_id) in ('owner', 'admin'));

-- 4. Organization Invitations
drop policy if exists "Org members view invites" on public.organization_invites;
drop policy if exists "Anyone select active invite by token" on public.organization_invites;
drop policy if exists "Owners/Admins manage invites" on public.organization_invites;

create policy "Anyone select active invite by token" on public.organization_invites for select using (expires_at > now() and revoked_at is null);
create policy "Owners/Admins manage invites" on public.organization_invites for all to authenticated using (invited_by::text = auth.uid()::text or public.get_user_org_role(organization_id) in ('owner', 'admin'));

-- 5. Projects (Viewers explicitly blocked from write/delete)
drop policy if exists "Org members view projects" on public.projects;
drop policy if exists "Non-viewers insert/update projects" on public.projects;
drop policy if exists "Owners/Admins delete projects" on public.projects;

create policy "Org members view projects" on public.projects for select to authenticated using (public.is_org_member(organization_id));
create policy "Non-viewers write projects" on public.projects for insert to authenticated with check (public.get_user_org_role(organization_id) in ('owner', 'admin', 'member'));
create policy "Non-viewers update projects" on public.projects for update to authenticated using (public.get_user_org_role(organization_id) in ('owner', 'admin', 'member'));
create policy "Owners/Admins delete projects" on public.projects for delete to authenticated using (public.get_user_org_role(organization_id) in ('owner', 'admin'));

-- 6. Transactions (Viewers explicitly blocked from write/delete)
drop policy if exists "Org members view transactions" on public.transactions;
drop policy if exists "Non-viewers write transactions" on public.transactions;

create policy "Org members view transactions" on public.transactions for select to authenticated using (paid_by::text = auth.uid()::text or public.is_org_member(organization_id));
create policy "Non-viewers write transactions" on public.transactions for insert to authenticated with check (public.get_user_org_role(organization_id) in ('owner', 'admin', 'member'));
create policy "Non-viewers update transactions" on public.transactions for update to authenticated using (public.get_user_org_role(organization_id) in ('owner', 'admin', 'member'));
create policy "Owners/Admins delete transactions" on public.transactions for delete to authenticated using (public.get_user_org_role(organization_id) in ('owner', 'admin'));

-- 7. Transaction Splits
drop policy if exists "Org members view splits" on public.transaction_splits;
create policy "Org members view splits" on public.transaction_splits for select using (
  exists (
    select 1 from public.transactions t
    where t.id = transaction_id and public.is_org_member(t.organization_id)
  )
);

-- 8. Project Notes, Tasks, Calendar Events
drop policy if exists "Org members view notes" on public.project_notes;
create policy "Org members view notes" on public.project_notes for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers write notes" on public.project_notes;
create policy "Non-viewers write notes" on public.project_notes for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

drop policy if exists "Org members view tasks" on public.tasks;
create policy "Org members view tasks" on public.tasks for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers write tasks" on public.tasks;
create policy "Non-viewers write tasks" on public.tasks for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

drop policy if exists "Org members view calendar" on public.calendar_events;
create policy "Org members view calendar" on public.calendar_events for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers write calendar" on public.calendar_events;
create policy "Non-viewers write calendar" on public.calendar_events for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

-- 9. Calendar Integrations (OAuth Secrets Safety)
drop policy if exists "Users manage own calendar integration" on public.calendar_integrations;
create policy "Users manage own calendar integration" on public.calendar_integrations for all using (user_id = auth.uid());

-- 10. Account Mappings & Export Batches
drop policy if exists "Org members view account mappings" on public.account_mappings;
create policy "Org members view account mappings" on public.account_mappings for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers manage account mappings" on public.account_mappings;
create policy "Non-viewers manage account mappings" on public.account_mappings for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

drop policy if exists "Org members view export batches" on public.export_batches;
create policy "Org members view export batches" on public.export_batches for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers create export batches" on public.export_batches;
create policy "Non-viewers create export batches" on public.export_batches for insert with check (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

-- 11. Activity Feed
drop policy if exists "Org members view activity" on public.activity;
create policy "Org members view activity" on public.activity for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers write activity" on public.activity;
create policy "Non-viewers write activity" on public.activity for insert with check (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

-- 12. Attachments
drop policy if exists "Org members view attachments" on public.attachments;
create policy "Org members view attachments" on public.attachments for select using (public.is_org_member(organization_id));

drop policy if exists "Non-viewers write attachments" on public.attachments;
create policy "Non-viewers write attachments" on public.attachments for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

-- 13. Secure RPC for Invite Acceptance
create or replace function public.accept_organization_invite(invite_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  inv_record record;
  caller_id uuid;
  member_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return json_build_object('success', false, 'error', 'Not authenticated');
  end if;

  select * into inv_record
  from public.organization_invites
  where token = invite_token
    and (accepted_at is null)
    and (revoked_at is null)
    and (expires_at > now());

  if inv_record is null then
    return json_build_object('success', false, 'error', 'Invalid, expired, or revoked invitation');
  end if;

  -- Generate deterministic member ID
  member_id := md5(inv_record.organization_id::text || '_' || caller_id::text)::uuid;

  -- Insert member record with invited role
  insert into public.organization_members (id, organization_id, user_id, role, joined_at)
  values (member_id, inv_record.organization_id, caller_id, inv_record.role, now())
  on conflict (organization_id, user_id) do update set role = inv_record.role;

  -- Mark invite as accepted
  update public.organization_invites
  set accepted_at = now()
  where id = inv_record.id;

  return json_build_object(
    'success', true,
    'organization_id', inv_record.organization_id,
    'role', inv_record.role
  );
end;
$$;

grant execute on function public.accept_organization_invite(text) to authenticated;

-- 14. Secure RPC to fetch active invite by token (bypasses member check for join page)
create or replace function public.get_invite_by_token(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  inv_record record;
  org_name text;
  org_currency text;
begin
  select i.*, o.name as org_name, o.currency as org_currency
  into inv_record
  from public.organization_invites i
  left join public.organizations o on o.id = i.organization_id
  where i.token = p_token
    and i.revoked_at is null
    and i.expires_at > now();

  if inv_record is null then
    return null;
  end if;

  return json_build_object(
    'id', inv_record.id,
    'organization_id', inv_record.organization_id,
    'email', inv_record.email,
    'role', inv_record.role,
    'token', inv_record.token,
    'expires_at', inv_record.expires_at,
    'accepted_at', inv_record.accepted_at,
    'invited_by', inv_record.invited_by,
    'created_at', inv_record.created_at,
    'organizations', json_build_object('name', inv_record.org_name, 'currency', inv_record.org_currency)
  );
end;
$$;

grant execute on function public.get_invite_by_token(text) to anon, authenticated;
