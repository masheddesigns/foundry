-- FOUNDRY DATABASE SCHEMA & RLS POLICIES

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Profiles Table (Users)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  avatar text,
  created_at timestamptz default now()
);

-- 2. Projects Table (Products / Ventures)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text default '🚀',
  color text default '#3b82f6',
  is_active boolean default true,
  organization_id uuid default '00000000-0000-0000-0000-000000000000',
  created_at timestamptz default now()
);

-- 3. Transactions Table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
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
  created_at timestamptz default now()
);

-- 4. Transaction Splits Table (Normalized 1:N splits)
create table if not exists public.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id) on delete cascade not null,
  profile_id uuid references public.profiles(id) on delete cascade not null,
  amount numeric(12, 2) not null check (amount >= 0),
  percentage numeric(5, 2),
  is_settled boolean default false,
  created_at timestamptz default now()
);

-- 5. Attachments Table
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id) on delete cascade,
  file_url text not null,
  file_name text not null,
  size integer not null,
  created_at timestamptz default now()
);

-- Indexes for high-performance accounting queries
create index if not exists idx_transactions_type on public.transactions(type);
create index if not exists idx_transactions_project on public.transactions(project_id);
create index if not exists idx_transactions_date on public.transactions(transaction_date desc);
create index if not exists idx_splits_tx_id on public.transaction_splits(transaction_id);
create index if not exists idx_splits_profile_id on public.transaction_splits(profile_id);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_splits enable row level security;
alter table public.attachments enable row level security;

-- Permissive RLS Policies for authenticated workspace team members
create policy "Allow read profiles" on public.profiles for select using (true);
create policy "Allow update profile self" on public.profiles for update using (auth.uid() = id);

create policy "Allow read projects" on public.projects for select using (true);
create policy "Allow insert projects" on public.projects for insert with check (true);
create policy "Allow update projects" on public.projects for update using (true);

create policy "Allow read transactions" on public.transactions for select using (true);
create policy "Allow insert transactions" on public.transactions for insert with check (true);
create policy "Allow update transactions" on public.transactions for update using (true);
create policy "Allow delete transactions" on public.transactions for delete using (true);

create policy "Allow read splits" on public.transaction_splits for select using (true);
create policy "Allow insert splits" on public.transaction_splits for insert with check (true);
create policy "Allow update splits" on public.transaction_splits for update using (true);
create policy "Allow delete splits" on public.transaction_splits for delete using (true);

create policy "Allow attachments access" on public.attachments for all using (true);

-- Auth Trigger for Supabase Profile Auto-creation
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
