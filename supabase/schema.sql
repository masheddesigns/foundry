-- FOUNDRY PHASE 4 DATABASE SCHEMA & RLS POLICIES

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Profiles Table (Users)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  avatar text,
  phone text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Organizations Table
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  logo_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. Organization Memberships
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'pending')),
  joined_at timestamptz default now(),
  created_at timestamptz default now(),
  unique (organization_id, user_id)
);

-- 4. Organization Invitations
create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  email text not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  token text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  invited_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz default now()
);

-- 5. Projects Table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  name text not null,
  emoji text default '🚀',
  color text default '#3b82f6',
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 6. Transactions Table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade not null,
  type text not null check (type in ('income', 'expense', 'funding', 'transfer')),
  project_id uuid references public.projects(id) on delete set null,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text default 'USD',
  category text not null,
  description text,
  paid_by uuid references public.profiles(id) not null,
  payment_method text default 'card',
  receipt text,
  sync_state text default 'synced' check (sync_state in ('synced', 'pending_sync', 'offline', 'sync_failed')),
  transaction_date timestamptz not null default now(),
  created_by uuid references public.profiles(id),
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
  due_date timestamptz,
  completed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 10. Calendar Events Table (Phase 4)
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

-- 11. User Google Calendar Integrations Table (User-Level OAuth)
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

-- 12. Activity Feed Table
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

-- 13. Attachments Table
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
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
create index if not exists idx_calendar_events_org on public.calendar_events(organization_id);
create index if not exists idx_calendar_events_start on public.calendar_events(start_at desc);

-- Helper RLS Functions
create or replace function public.is_org_member(check_org_id uuid)
returns boolean as $$
begin
  return exists (
    select 1 from public.organization_members
    where organization_id = check_org_id
      and user_id = auth.uid()
      and status = 'active'
  );
end;
$$ language plpgsql security definer;

create or replace function public.get_user_org_role(check_org_id uuid)
returns text as $$
declare
  user_role text;
begin
  select role into user_role
  from public.organization_members
  where organization_id = check_org_id
    and user_id = auth.uid()
    and status = 'active';
  return user_role;
end;
$$ language plpgsql security definer;

-- Enable RLS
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
alter table public.activity enable row level security;
alter table public.attachments enable row level security;

-- Policies for Calendar Events & Integrations
create policy "Org Members view calendar events" on public.calendar_events
  for select using (public.is_org_member(organization_id));
create policy "Non-viewer Members write calendar events" on public.calendar_events
  for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

create policy "Users manage self calendar integrations" on public.calendar_integrations
  for all using (auth.uid() = user_id);

-- Other RLS Policies
create policy "Read public profiles" on public.profiles for select using (true);
create policy "Update self profile" on public.profiles for update using (auth.uid() = id);

create policy "Org Members view Organization" on public.organizations
  for select using (public.is_org_member(id));
create policy "Authenticated users create Organization" on public.organizations
  for insert with check (auth.uid() is not null);
create policy "Owner/Admin update Organization" on public.organizations
  for update using (public.get_user_org_role(id) in ('owner', 'admin'));
create policy "Owner delete Organization" on public.organizations
  for delete using (public.get_user_org_role(id) = 'owner');

create policy "Org Members view members" on public.organization_members
  for select using (public.is_org_member(organization_id));
create policy "Owner/Admin manage members" on public.organization_members
  for all using (public.get_user_org_role(organization_id) in ('owner', 'admin'));

create policy "Org Members view invites" on public.organization_invites
  for select using (public.is_org_member(organization_id));
create policy "Owner/Admin manage invites" on public.organization_invites
  for all using (public.get_user_org_role(organization_id) in ('owner', 'admin'));

create policy "Org Members view projects" on public.projects
  for select using (public.is_org_member(organization_id));
create policy "Non-viewer Members write projects" on public.projects
  for insert with check (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');
create policy "Non-viewer Members update projects" on public.projects
  for update using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

create policy "Org Members view transactions" on public.transactions
  for select using (public.is_org_member(organization_id));
create policy "Non-viewer Members write transactions" on public.transactions
  for insert with check (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');
create policy "Non-viewer Members update transactions" on public.transactions
  for update using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');
create policy "Owner/Admin delete transactions" on public.transactions
  for delete using (public.get_user_org_role(organization_id) in ('owner', 'admin'));

create policy "Org Members view splits" on public.transaction_splits
  for select using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id and public.is_org_member(t.organization_id)
  ));
create policy "Non-viewer Members write splits" on public.transaction_splits
  for all using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id and public.is_org_member(t.organization_id) and public.get_user_org_role(t.organization_id) != 'viewer'
  ));

create policy "Org Members view notes" on public.project_notes
  for select using (public.is_org_member(organization_id));
create policy "Non-viewer Members write notes" on public.project_notes
  for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

create policy "Org Members view tasks" on public.tasks
  for select using (public.is_org_member(organization_id));
create policy "Non-viewer Members write tasks" on public.tasks
  for all using (public.is_org_member(organization_id) and public.get_user_org_role(organization_id) != 'viewer');

create policy "Org Members view activity" on public.activity
  for select using (public.is_org_member(organization_id));
create policy "Members insert activity" on public.activity
  for insert with check (public.is_org_member(organization_id));

-- Trigger for auth user creation
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, avatar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update set
    name = excluded.name,
    avatar = excluded.avatar;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
