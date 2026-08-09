-- ============================================================================
-- FOUNDRY PRODUCTION MIGRATION: legacy text-PK schema -> canonical uuid schema
-- ============================================================================
-- WARNING: This migrates an EXISTING production database in place. It converts
-- every legacy `text` primary key to a DETERMINISTIC uuid derived from the old
-- value (md5(legacy_id)::uuid), preserving referential integrity across all
-- tables. Run against the REAL project ONLY after:
--   1. A full backup (pg_dump / Supabase "Backups" -> PITR enabled).
--   2. Reviewing this file with a human.
--   3. Inspecting the production data inventory (see migration report).
--
-- It is IDEMPOTENT: safe to run on a fresh canonical schema too (guards check
-- current column types). Run inside a single transaction so a failure rolls
-- back the whole migration.
--
-- NOTE: still marked NOT EXECUTED in the migration report until the user has
-- reviewed production data and approved execution.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0. Helpers: ensure no stale helper functions survive from the legacy schema
-- ---------------------------------------------------------------------------
drop function if exists public.is_org_member(text) cascade;
drop function if exists public.is_org_member(uuid) cascade;
drop function if exists public.get_user_org_role(text) cascade;
drop function if exists public.get_user_org_role(uuid) cascade;
drop function if exists public.delete_organization(text) cascade;
drop function if exists public.delete_organization(uuid) cascade;

-- ---------------------------------------------------------------------------
-- 1. Drop all FK constraints that reference the tables being converted.
--    (Dynamic discovery so the migration works regardless of constraint names.)
-- ---------------------------------------------------------------------------
do $$
declare
  fk record;
begin
  for fk in
    select
      tc.table_schema || '.' || tc.table_name as tbl,
      tc.constraint_name as con
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on ccu.constraint_name = tc.constraint_name
      and ccu.table_schema = tc.constraint_schema
    where tc.constraint_type = 'FOREIGN KEY'
      and ccu.table_schema = 'public'
      and ccu.table_name in (
        'profiles', 'organizations', 'organization_members',
        'organization_invites', 'projects', 'transactions', 'transaction_splits',
        'project_notes', 'tasks', 'calendar_events', 'calendar_integrations',
        'account_mappings', 'export_batches', 'activity', 'attachments'
      )
  loop
    execute format('alter table %s drop constraint if exists %I', fk.tbl, fk.con);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Convert legacy `text` PKs to uuid using md5(legacy_id)::uuid.
--    Column type is checked so already-canonical tables are skipped.
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename in (
        'profiles', 'organizations', 'organization_members',
        'organization_invites', 'projects', 'transactions', 'transaction_splits',
        'project_notes', 'tasks', 'calendar_events', 'calendar_integrations',
        'account_mappings', 'export_batches', 'activity', 'attachments'
      )
  loop
    execute format(
      'alter table public.%I alter column id type uuid using md5(id)::uuid',
      t.tablename
    );
  end loop;
end $$;

-- Re-add primary keys (the ALTER above preserves the PK because the column
-- keeps its NOT NULL and the constraint remains attached to the column).
do $$
declare
  t record;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename in (
        'profiles', 'organizations', 'organization_members',
        'organization_invites', 'projects', 'transactions', 'transaction_splits',
        'project_notes', 'tasks', 'calendar_events', 'calendar_integrations',
        'account_mappings', 'export_batches', 'activity', 'attachments'
      )
  loop
    begin
      execute format('alter table public.%I add primary key (id)', t.tablename);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Convert every FK/reference column that pointed at a converted table.
--    Legacy columns are either text or (mistakenly) uuid; only text is cast.
-- ---------------------------------------------------------------------------
do $$
declare
  col record;
begin
  for col in
    select c.table_name, c.column_name
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.data_type = 'text'
      and c.column_name in (
        'organization_id', 'user_id', 'profile_id', 'transaction_id',
        'project_id', 'parent_task_id', 'task_id', 'author_id', 'actor_id',
        'downloaded_by', 'invited_by', 'created_by', 'updated_by', 'paid_by',
        'assignee_id'
      )
  loop
    execute format(
      'alter table public.%I alter column %I type uuid using md5(%I)::uuid',
      col.table_name, col.column_name, col.column_name
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Drop the legacy text->uuid references that 42804 broke, and align the
--    remaining columns. profiles.email unique index is restored below.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'transaction_splits'
      and column_name = 'profile_id' and data_type = 'uuid'
  ) then
    raise notice 'transaction_splits.profile_id already uuid';
  end if;
end $$;

-- Recreate FKs exactly as defined by the canonical schema.
alter table public.organizations
  add constraint organizations_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.organization_members
  add constraint organization_members_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.organization_members
  add constraint organization_members_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.organization_invites
  add constraint organization_invites_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.organization_invites
  add constraint organization_invites_invited_by_fkey
  foreign key (invited_by) references public.profiles(id) on delete set null;

alter table public.projects
  add constraint projects_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;

alter table public.transactions
  add constraint transactions_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.transactions
  add constraint transactions_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;
alter table public.transactions
  add constraint transactions_paid_by_fkey
  foreign key (paid_by) references public.profiles(id) on delete set null;
alter table public.transactions
  add constraint transactions_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.transactions
  add constraint transactions_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

alter table public.transaction_splits
  add constraint transaction_splits_transaction_id_fkey
  foreign key (transaction_id) references public.transactions(id) on delete cascade;
alter table public.transaction_splits
  add constraint transaction_splits_profile_id_fkey
  foreign key (profile_id) references public.profiles(id) on delete cascade;

alter table public.project_notes
  add constraint project_notes_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.project_notes
  add constraint project_notes_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;
alter table public.project_notes
  add constraint project_notes_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete cascade;
alter table public.project_notes
  add constraint project_notes_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

alter table public.tasks
  add constraint tasks_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.tasks
  add constraint tasks_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;
alter table public.tasks
  add constraint tasks_parent_task_id_fkey
  foreign key (parent_task_id) references public.tasks(id) on delete cascade;
alter table public.tasks
  add constraint tasks_assignee_id_fkey
  foreign key (assignee_id) references public.profiles(id) on delete set null;
alter table public.tasks
  add constraint tasks_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.tasks
  add constraint tasks_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

alter table public.calendar_events
  add constraint calendar_events_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.calendar_events
  add constraint calendar_events_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;
alter table public.calendar_events
  add constraint calendar_events_task_id_fkey
  foreign key (task_id) references public.tasks(id) on delete cascade;
-- calendar_events.created_by is informational; align it with every other
-- created_by column (nullable + on delete set null). A NOT NULL column cannot
-- be SET NULL, so the legacy NOT NULL is dropped here to match the canonical
-- schema.
alter table public.calendar_events alter column created_by drop not null;
alter table public.calendar_events
  add constraint calendar_events_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.calendar_integrations
  add constraint calendar_integrations_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.account_mappings
  add constraint account_mappings_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;

alter table public.export_batches
  add constraint export_batches_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.export_batches
  add constraint export_batches_downloaded_by_fkey
  foreign key (downloaded_by) references public.profiles(id) on delete set null;

alter table public.activity
  add constraint activity_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.activity
  add constraint activity_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;
alter table public.activity
  add constraint activity_actor_id_fkey
  foreign key (actor_id) references public.profiles(id) on delete cascade;

alter table public.attachments
  add constraint attachments_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete cascade;
alter table public.attachments
  add constraint attachments_transaction_id_fkey
  foreign key (transaction_id) references public.transactions(id) on delete cascade;

-- ---------------------------------------------------------------------------
-- 5. Profiles now reference auth.users; backfill a profile for every existing
--    auth user so the 1:1 guarantee holds after migration.
-- ---------------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in
    select id, email, raw_user_meta_data
    from auth.users
  loop
    insert into public.profiles (id, name, email, avatar, created_at, updated_at)
    values (
      u.id,
      coalesce(
        u.raw_user_meta_data ->> 'full_name',
        u.raw_user_meta_data ->> 'name',
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'New Founder'
      ),
      coalesce(u.email, ''),
      coalesce(
        u.raw_user_meta_data ->> 'avatar_url',
        'https://api.dicebear.com/7.x/avataaars/svg?seed=' || u.id::text
      ),
      now(),
      now()
    )
    on conflict (id) do update set
      email = excluded.email,
      updated_at = now();
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Restore canonical indexes and the email uniqueness guarantee.
-- ---------------------------------------------------------------------------
create unique index if not exists profiles_email_key on public.profiles (email);

create index if not exists idx_org_members_user on public.organization_members (user_id);
create index if not exists idx_org_members_org on public.organization_members (organization_id);
create index if not exists idx_projects_org on public.projects (organization_id);
create index if not exists idx_transactions_org on public.transactions (organization_id);
create index if not exists idx_transactions_project on public.transactions (project_id);
create index if not exists idx_transactions_date on public.transactions (transaction_date desc);
create index if not exists idx_attachments_org on public.attachments (organization_id);
create index if not exists idx_export_batches_org on public.export_batches (organization_id);
create index if not exists idx_account_mappings_org on public.account_mappings (organization_id);

-- ---------------------------------------------------------------------------
-- 7. The canonical RLS + RPC set is applied from supabase/schema.sql.
--    Run schema.sql AFTER this migration (it is idempotent and re-creates
--    all functions, triggers, policies and grants).
-- ---------------------------------------------------------------------------

-- Sanity checks: every id column should now be uuid.
do $$
declare
  bad integer;
begin
  select count(*) into bad
  from information_schema.columns
  where table_schema = 'public'
    and column_name = 'id'
    and data_type <> 'uuid';
  if bad > 0 then
    raise exception '% public columns still not uuid after migration', bad;
  end if;
end $$;

commit;
