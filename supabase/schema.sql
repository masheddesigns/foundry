-- ============================================================================
-- FOUNDRY CANONICAL PRODUCTION SCHEMA (Supabase source-of-truth)
-- Rewritten for the Supabase-only migration.
-- Design rules (see docs/foundry-supabase-migration-report.md):
--   1. Every id is a Postgres-generated uuid (gen_random_uuid()).
--   2. profiles.id == auth.users.id (1:1, no client-inserted rows needed).
--   3. Ownership is defined by organization_members.role = 'owner' ONLY.
--      organizations.created_by is informational (never used for RLS).
--   4. All membership/invite mutations run through security-definer RPCs so
--      last-owner protection and role integrity are enforced atomically.
--   5. No sync layer, no localStorage fallback: Supabase is the only store.
--   6. Invitations are shareable-token based (uuid); email is metadata only.
--
-- Apply to a fresh project OR run supabase/migration.sql on an existing one.
-- ============================================================================

-- gen_random_uuid() is built into PostgreSQL 13+. No extension required.

-- ---------------------------------------------------------------------------
-- 0. Updated-at trigger helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Profiles (1:1 with auth.users; created by trigger, not by clients)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  avatar text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_key on public.profiles (email);
create index if not exists profiles_name_idx on public.profiles (name);

-- Auto-provision a profile whenever a new auth user is created (OAuth / OTP).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'New Founder'
  );
  insert into public.profiles (id, name, email, avatar)
  values (
    new.id,
    derived_name,
    coalesce(new.email, ''),
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      'https://api.dicebear.com/7.x/avataaars/svg?seed=' || new.id::text
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Organizations
-- ---------------------------------------------------------------------------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  currency text not null default 'INR',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Organization Memberships (ownership source of truth)
-- ---------------------------------------------------------------------------
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'pending')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists idx_org_members_user on public.organization_members (user_id);
create index if not exists idx_org_members_org on public.organization_members (organization_id);

-- ---------------------------------------------------------------------------
-- 4. Organization Invitations (shareable token; email is metadata only)
-- ---------------------------------------------------------------------------
create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null default '',
  role text not null default 'member' check (role in ('member', 'viewer')),
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  invited_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_org_invites_org on public.organization_invites (organization_id);
create index if not exists idx_org_invites_token on public.organization_invites (token);

-- ---------------------------------------------------------------------------
-- 5. Projects
-- ---------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  emoji text not null default '🚀',
  color text not null default '#3b82f6',
  is_active boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_org on public.projects (organization_id);
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Transactions
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'funding', 'transfer')),
  project_id uuid references public.projects(id) on delete set null,
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'INR',
  category text not null,
  description text,
  paid_by uuid references public.profiles(id) on delete set null,
  payment_method text not null default 'card',
  receipt text,
  sync_state text not null default 'synced' check (sync_state in ('synced', 'pending_sync', 'offline', 'sync_failed')),
  transaction_date timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_org on public.transactions (organization_id);
create index if not exists idx_transactions_project on public.transactions (project_id);
create index if not exists idx_transactions_date on public.transactions (transaction_date desc);
create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Transaction Splits (1:N)
-- ---------------------------------------------------------------------------
create table if not exists public.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount >= 0),
  percentage numeric(5, 2),
  is_settled boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_splits_tx on public.transaction_splits (transaction_id);
create index if not exists idx_splits_profile on public.transaction_splits (profile_id);

-- ---------------------------------------------------------------------------
-- 8. Project Notes
-- ---------------------------------------------------------------------------
create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notes_project on public.project_notes (project_id);
create trigger project_notes_set_updated_at
  before update on public.project_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 9. Tasks (2-level tree via parent_task_id)
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  due_date timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_project on public.tasks (project_id);
create index if not exists idx_tasks_parent on public.tasks (parent_task_id);
create index if not exists idx_tasks_org on public.tasks (organization_id);
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 10. Calendar Events
-- ---------------------------------------------------------------------------
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null,
  description text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  timezone text not null default 'UTC',
  location text,
  google_calendar_id text,
  google_event_id text,
  sync_status text not null default 'not_synced' check (sync_status in ('synced', 'pending_sync', 'not_synced', 'sync_error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_org on public.calendar_events (organization_id);
create index if not exists idx_events_start on public.calendar_events (start_at);
create trigger calendar_events_set_updated_at
  before update on public.calendar_events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 11. Google Calendar Integrations (OAuth secrets stay here, never client)
-- ---------------------------------------------------------------------------
create table if not exists public.calendar_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  provider text not null default 'google',
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  is_connected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger calendar_integrations_set_updated_at
  before update on public.calendar_integrations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 12. Zoho Books Account Mappings
-- ---------------------------------------------------------------------------
create table if not exists public.account_mappings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category text not null,
  zoho_account text not null,
  payment_method text,
  zoho_payment_account text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, category)
);

create index if not exists idx_account_mappings_org on public.account_mappings (organization_id);
create trigger account_mappings_set_updated_at
  before update on public.account_mappings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 13. Financial Export Batches
-- ---------------------------------------------------------------------------
create table if not exists public.export_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  export_type text not null check (export_type in ('zoho_csv', 'standard_csv', 'excel', 'pdf', 'founder_settlements')),
  record_count integer not null check (record_count >= 0),
  total_amount numeric(14, 2) not null check (total_amount >= 0),
  downloaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_export_batches_org on public.export_batches (organization_id);

-- ---------------------------------------------------------------------------
-- 14. Activity Feed
-- ---------------------------------------------------------------------------
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete cascade not null,
  type text not null,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_org on public.activity (organization_id);
create index if not exists idx_activity_project on public.activity (project_id);

-- ---------------------------------------------------------------------------
-- 15. Attachments
-- ---------------------------------------------------------------------------
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete cascade,
  file_url text not null,
  file_name text not null,
  size integer not null check (size >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_attachments_org on public.attachments (organization_id);
create index if not exists idx_attachments_tx on public.attachments (transaction_id);

-- ============================================================================
-- SECURITY-DEFINER HELPERS
-- ============================================================================

create or replace function public.is_org_member(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = check_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.get_user_org_role(check_org_id uuid)
returns text
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select m.role
  from public.organization_members m
  where m.organization_id = check_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
  limit 1;
$$;

create or replace function public.is_org_admin(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select public.get_user_org_role(check_org_id) in ('owner', 'admin');
$$;

create or replace function public.is_org_viewer(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select public.get_user_org_role(check_org_id) = 'viewer';
$$;

-- ============================================================================
-- ATOMIC WRITE RPCs (enforce ownership & last-owner protection server-side)
-- ============================================================================

-- Create an organization and grant the caller the 'owner' membership in one
-- transaction. Returns the new organization id.
create or replace function public.create_organization_with_owner(
  p_name text,
  p_description text default null,
  p_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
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

  return org_id;
end;
$$;

-- Create an invite token. Owner/admin only. Invites can never grant owner/admin.
create or replace function public.create_organization_invite(
  p_org_id uuid,
  p_email text default '',
  p_role text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_role text := public.get_user_org_role(p_org_id);
  invite_token uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can create invitations';
  end if;
  if p_role not in ('member', 'viewer') then
    raise exception 'Invitation role must be member or viewer';
  end if;

  insert into public.organization_invites (organization_id, email, role, invited_by)
  values (p_org_id, coalesce(p_email, ''), p_role, auth.uid())
  returning token into invite_token;

  return invite_token;
end;
$$;

-- Fetch a valid invite by token for the public join page. No auth required.
create or replace function public.get_invite_by_token(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  inv_record record;
begin
  select i.*, o.name as org_name, o.currency as org_currency
  into inv_record
  from public.organization_invites i
  join public.organizations o on o.id = i.organization_id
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
    'organization_name', inv_record.org_name,
    'organization_currency', inv_record.org_currency
  );
end;
$$;

-- Atomically accept an invite: create membership (never owner/admin), mark the
-- invite accepted, and return the resulting organization_id + role.
create or replace function public.accept_organization_invite(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  inv_record record;
  caller_id uuid := auth.uid();
  granted_role text;
begin
  if caller_id is null then
    return json_build_object('success', false, 'error', 'Not authenticated');
  end if;

  select * into inv_record
  from public.organization_invites
  where token = p_token
    and accepted_at is null
    and revoked_at is null
    and expires_at > now();

  if inv_record is null then
    return json_build_object('success', false, 'error', 'Invalid, expired, or revoked invitation');
  end if;

  granted_role := inv_record.role;

  insert into public.organization_members (organization_id, user_id, role)
  values (inv_record.organization_id, caller_id, granted_role)
  on conflict (organization_id, user_id) do nothing;

  -- If the caller is already a member, keep their existing role (no elevation
  -- through re-using an invite link).
  select m.role into granted_role
  from public.organization_members m
  where m.organization_id = inv_record.organization_id
    and m.user_id = caller_id
  limit 1;

  update public.organization_invites
  set accepted_at = now()
  where id = inv_record.id;

  return json_build_object(
    'success', true,
    'organization_id', inv_record.organization_id,
    'role', granted_role
  );
end;
$$;

-- Revoke an invite token. Owner/admin only.
create or replace function public.revoke_organization_invite(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  inv_record record;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into inv_record
  from public.organization_invites
  where token = p_token;

  if inv_record is null then
    return false;
  end if;

  if public.get_user_org_role(inv_record.organization_id) not in ('owner', 'admin') then
    raise exception 'Only owners and admins can revoke invitations';
  end if;

  update public.organization_invites
  set revoked_at = now()
  where id = inv_record.id;

  return true;
end;
$$;

-- Change a member's role with last-owner protection. Owners may set any role;
-- admins may only manage non-owner roles.
create or replace function public.update_org_member_role(
  p_org_id uuid,
  p_target_user_id uuid,
  p_new_role text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_role text := public.get_user_org_role(p_org_id);
  target_role text;
  owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can change member roles';
  end if;
  if p_new_role not in ('owner', 'admin', 'member', 'viewer') then
    raise exception 'Invalid role';
  end if;
  if caller_role = 'admin' and p_new_role in ('owner', 'admin') then
    raise exception 'Admins cannot grant owner or admin roles';
  end if;

  select m.role into target_role
  from public.organization_members m
  where m.organization_id = p_org_id and m.user_id = p_target_user_id;

  if target_role is null then
    raise exception 'Target user is not a member of this organization';
  end if;

  if target_role = 'owner' and p_new_role != 'owner' then
    select count(*) into owner_count
    from public.organization_members
    where organization_id = p_org_id and role = 'owner';
    if owner_count <= 1 then
      raise exception 'Cannot remove the last owner. Transfer ownership first.';
    end if;
  end if;

  update public.organization_members
  set role = p_new_role
  where organization_id = p_org_id and user_id = p_target_user_id;

  return true;
end;
$$;

-- Remove a member (owner/admin). Last-owner protected.
create or replace function public.remove_org_member(
  p_org_id uuid,
  p_target_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_role text := public.get_user_org_role(p_org_id);
  target_role text;
  owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can remove members';
  end if;

  select m.role into target_role
  from public.organization_members m
  where m.organization_id = p_org_id and m.user_id = p_target_user_id;

  if target_role is null then
    return false;
  end if;

  if target_role = 'owner' then
    select count(*) into owner_count
    from public.organization_members
    where organization_id = p_org_id and role = 'owner';
    if owner_count <= 1 then
      raise exception 'Cannot remove the last owner. Transfer ownership first.';
    end if;
  end if;

  delete from public.organization_members
  where organization_id = p_org_id and user_id = p_target_user_id;

  return true;
end;
$$;

-- A member leaving on their own. Last-owner protected.
create or replace function public.leave_organization(p_org_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  my_role text;
  owner_count integer;
begin
  if caller_id is null then
    raise exception 'Not authenticated';
  end if;

  select m.role into my_role
  from public.organization_members m
  where m.organization_id = p_org_id and m.user_id = caller_id;

  if my_role is null then
    return false;
  end if;

  if my_role = 'owner' then
    select count(*) into owner_count
    from public.organization_members
    where organization_id = p_org_id and role = 'owner';
    if owner_count <= 1 then
      raise exception 'You are the only owner. Delete the organization or transfer ownership first.';
    end if;
  end if;

  delete from public.organization_members
  where organization_id = p_org_id and user_id = caller_id;

  return true;
end;
$$;

-- Permanently delete an organization (cascades all children). Owner only.
create or replace function public.delete_organization(p_org_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if public.get_user_org_role(p_org_id) != 'owner' then
    raise exception 'Only the organization owner can delete it';
  end if;

  delete from public.organizations where id = p_org_id;
  return true;
end;
$$;

-- Update an organization (owner/admin). Kept as RPC so slug conflicts are
-- resolved server-side rather than surfacing constraint errors to the client.
create or replace function public.update_organization(
  p_org_id uuid,
  p_name text default null,
  p_description text default null,
  p_currency text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_role text := public.get_user_org_role(p_org_id);
  base_slug text;
  candidate_slug text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can update the organization';
  end if;

  if p_name is not null and nullif(trim(p_name), '') is not null then
    base_slug := trim(both '-' from lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g')));
    if base_slug = '' then base_slug := 'workspace'; end if;
    candidate_slug := base_slug;
    loop
      begin
        update public.organizations
        set name = trim(p_name),
            slug = candidate_slug,
            description = coalesce(p_description, description),
            currency = coalesce(nullif(p_currency, ''), currency)
        where id = p_org_id;
        exit;
      exception when unique_violation then
        candidate_slug := base_slug || '-' || substr(md5(random()::text), 1, 6);
      end;
    end loop;
  else
    update public.organizations
    set description = coalesce(p_description, description),
        currency = coalesce(nullif(p_currency, ''), currency)
    where id = p_org_id;
  end if;

  return true;
end;
$$;

-- ============================================================================
-- RLS ENABLE + POLICIES
-- ============================================================================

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

-- 1. Profiles ---------------------------------------------------------------
drop policy if exists "Profiles: select self or shared org member" on public.profiles;
create policy "Profiles: select self or shared org member"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.organization_members m1
      join public.organization_members m2 on m1.organization_id = m2.organization_id
      where m1.user_id = auth.uid() and m2.user_id = public.profiles.id
    )
  );

drop policy if exists "Profiles: insert own profile" on public.profiles;
create policy "Profiles: insert own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

drop policy if exists "Profiles: update own profile" on public.profiles;
create policy "Profiles: update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 2. Organizations ----------------------------------------------------------
drop policy if exists "Organizations: select member" on public.organizations;
create policy "Organizations: select member"
  on public.organizations for select to authenticated
  using (public.is_org_member(id));

drop policy if exists "Organizations: insert own" on public.organizations;
create policy "Organizations: insert own"
  on public.organizations for insert to authenticated
  with check (created_by = auth.uid());

-- updates & deletes go through update_organization / delete_organization RPCs

-- 3. Organization Members ----------------------------------------------------
drop policy if exists "Members: select self or org member" on public.organization_members;
create policy "Members: select self or org member"
  on public.organization_members for select to authenticated
  using (user_id = auth.uid() or public.is_org_member(organization_id));

-- writes go through create_organization_with_owner / accept_organization_invite
-- / update_org_member_role / remove_org_member / leave_organization RPCs

-- 4. Organization Invites ----------------------------------------------------
drop policy if exists "Invites: select for owners/admins" on public.organization_invites;
create policy "Invites: select for owners/admins"
  on public.organization_invites for select to authenticated
  using (public.is_org_admin(organization_id));

-- create/revoke go through create_organization_invite / revoke_organization_invite
-- RPCs; accept goes through accept_organization_invite; join-page lookup goes
-- through get_invite_by_token (security definer, granted to anon).

-- 5. Projects ----------------------------------------------------------------
drop policy if exists "Projects: select member" on public.projects;
create policy "Projects: select member"
  on public.projects for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Projects: insert non-viewer" on public.projects;
create policy "Projects: insert non-viewer"
  on public.projects for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Projects: update non-viewer" on public.projects;
create policy "Projects: update non-viewer"
  on public.projects for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Projects: delete owner/admin" on public.projects;
create policy "Projects: delete owner/admin"
  on public.projects for delete to authenticated
  using (public.is_org_admin(organization_id));

-- 6. Transactions ------------------------------------------------------------
drop policy if exists "Transactions: select member" on public.transactions;
create policy "Transactions: select member"
  on public.transactions for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Transactions: insert non-viewer" on public.transactions;
create policy "Transactions: insert non-viewer"
  on public.transactions for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Transactions: update non-viewer" on public.transactions;
create policy "Transactions: update non-viewer"
  on public.transactions for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Transactions: delete owner/admin" on public.transactions;
create policy "Transactions: delete owner/admin"
  on public.transactions for delete to authenticated
  using (public.is_org_admin(organization_id));

-- 7. Transaction Splits ------------------------------------------------------
drop policy if exists "Splits: select via parent tx" on public.transaction_splits;
create policy "Splits: select via parent tx"
  on public.transaction_splits for select to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id and public.is_org_member(t.organization_id)
  ));

drop policy if exists "Splits: insert non-viewer" on public.transaction_splits;
create policy "Splits: insert non-viewer"
  on public.transaction_splits for insert to authenticated
  with check (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and public.is_org_member(t.organization_id)
      and public.is_org_viewer(t.organization_id) = false
  ));

drop policy if exists "Splits: update non-viewer" on public.transaction_splits;
create policy "Splits: update non-viewer"
  on public.transaction_splits for update to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and public.is_org_member(t.organization_id)
      and public.is_org_viewer(t.organization_id) = false
  ));

drop policy if exists "Splits: delete non-viewer" on public.transaction_splits;
create policy "Splits: delete non-viewer"
  on public.transaction_splits for delete to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and public.is_org_member(t.organization_id)
      and public.is_org_viewer(t.organization_id) = false
  ));

-- 8. Project Notes -----------------------------------------------------------
drop policy if exists "Notes: select member" on public.project_notes;
create policy "Notes: select member"
  on public.project_notes for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Notes: write non-viewer" on public.project_notes;
create policy "Notes: write non-viewer"
  on public.project_notes for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Notes: update non-viewer" on public.project_notes;
create policy "Notes: update non-viewer"
  on public.project_notes for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Notes: delete non-viewer" on public.project_notes;
create policy "Notes: delete non-viewer"
  on public.project_notes for delete to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 9. Tasks -------------------------------------------------------------------
drop policy if exists "Tasks: select member" on public.tasks;
create policy "Tasks: select member"
  on public.tasks for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Tasks: insert non-viewer" on public.tasks;
create policy "Tasks: insert non-viewer"
  on public.tasks for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Tasks: update non-viewer" on public.tasks;
create policy "Tasks: update non-viewer"
  on public.tasks for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Tasks: delete non-viewer" on public.tasks;
create policy "Tasks: delete non-viewer"
  on public.tasks for delete to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 10. Calendar Events --------------------------------------------------------
drop policy if exists "Events: select member" on public.calendar_events;
create policy "Events: select member"
  on public.calendar_events for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Events: insert non-viewer" on public.calendar_events;
create policy "Events: insert non-viewer"
  on public.calendar_events for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Events: update non-viewer" on public.calendar_events;
create policy "Events: update non-viewer"
  on public.calendar_events for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Events: delete non-viewer" on public.calendar_events;
create policy "Events: delete non-viewer"
  on public.calendar_events for delete to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 11. Calendar Integrations --------------------------------------------------
drop policy if exists "Calendar integrations: own row only" on public.calendar_integrations;
create policy "Calendar integrations: own row only"
  on public.calendar_integrations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 12. Account Mappings -------------------------------------------------------
drop policy if exists "Mappings: select member" on public.account_mappings;
create policy "Mappings: select member"
  on public.account_mappings for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Mappings: insert non-viewer" on public.account_mappings;
create policy "Mappings: insert non-viewer"
  on public.account_mappings for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Mappings: update non-viewer" on public.account_mappings;
create policy "Mappings: update non-viewer"
  on public.account_mappings for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Mappings: delete non-viewer" on public.account_mappings;
create policy "Mappings: delete non-viewer"
  on public.account_mappings for delete to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 13. Export Batches ---------------------------------------------------------
drop policy if exists "Export batches: select member" on public.export_batches;
create policy "Export batches: select member"
  on public.export_batches for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Export batches: insert non-viewer" on public.export_batches;
create policy "Export batches: insert non-viewer"
  on public.export_batches for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 14. Activity ---------------------------------------------------------------
drop policy if exists "Activity: select member" on public.activity;
create policy "Activity: select member"
  on public.activity for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Activity: insert non-viewer" on public.activity;
create policy "Activity: insert non-viewer"
  on public.activity for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- 15. Attachments ------------------------------------------------------------
drop policy if exists "Attachments: select member" on public.attachments;
create policy "Attachments: select member"
  on public.attachments for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Attachments: insert non-viewer" on public.attachments;
create policy "Attachments: insert non-viewer"
  on public.attachments for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Attachments: update non-viewer" on public.attachments;
create policy "Attachments: update non-viewer"
  on public.attachments for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false)
  with check (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

drop policy if exists "Attachments: delete non-viewer" on public.attachments;
create policy "Attachments: delete non-viewer"
  on public.attachments for delete to authenticated
  using (public.is_org_member(organization_id) and public.is_org_viewer(organization_id) = false);

-- ---------------------------------------------------------------------------
-- 16. Settlements (UPI / payments) — append-only audit records.
--     A settlement NEVER mutates the original transaction or split; it is a
--     separate record that reduces the split's outstanding balance.
-- ---------------------------------------------------------------------------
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

-- Split balances view: outstanding = amount - confirmed settlements.
-- security_invoker = true so the view honours RLS on the underlying tables.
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

-- Settlements are append-only audit records: no update/delete policies.

-- ============================================================================
-- PERMISSIONS
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
grant all on all functions in schema public to authenticated;

grant select on public.split_balances to authenticated;

grant execute on function public.get_invite_by_token(uuid) to anon, authenticated;

-- All other functions are security definer and only callable by the app via
-- the authenticated role; anon has no write surface beyond the join-page lookup.
