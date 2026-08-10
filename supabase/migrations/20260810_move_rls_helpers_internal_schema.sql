-- ============================================================================
-- MOVE RLS HELPERS INTO A PRIVATE `internal` SCHEMA
-- (supersedes 20260810_harden_function_privileges.sql — do NOT apply both;
--  every hardening step is folded into this file below)
--
-- Why: the four SECURITY DEFINER helpers (is_org_member, is_org_admin,
-- is_org_viewer, get_user_org_role) are used by RLS policies and by the
-- atomic-write RPCs. They were in `public`, so PostgREST exposed them at
-- /rest/v1/rpc and Supabase's Security Advisor flagged them
-- (lints 0028/0029, anon/authenticated_security_definer_function_executable,
-- which only inspect schemas listed in pgrst.db_schemas — `public` by
-- default). Moving them to `internal` removes them from the Data API and
-- from those lints without changing the authorization model.
--
-- They MUST remain SECURITY DEFINER: they read organization_members as the
-- function owner, which is what breaks RLS recursion (the members table's own
-- policy calls these helpers). Each keeps `set search_path = ''` and fully
-- qualified object names.
--
-- IMPORTANT (verified empirically): RLS policies are evaluated in the invoking
-- role's context, so `authenticated` MUST keep EXECUTE on the three policy
-- helpers — without it every member query fails with "permission denied for
-- function is_org_member" even though the schema is unexposed. That grant is
-- not an API surface. get_user_org_role gets NO grant: it is only reachable
-- from inside SECURITY DEFINER functions, which run as their owner.
--
-- Order of operations (safe on a FRESH DB, a legacy pre-hardening DB, or an
-- already-hardened DB — every statement is idempotent):
--   0. legacy-upgrade hygiene: lock search_path on the RPCs/triggers that a
--      pre-hardening database would have created without it; convert
--      set_updated_at() to SECURITY INVOKER
--   1. create the `internal` schema (+ usage grants)
--   2. create the internal helper functions
--   3. recreate the RPCs (NULL-safe role gates + internal.get_user_org_role)
--      including the hardened accept_organization_invite
--   4. drop every RLS policy on the tenant tables (they reference the old
--      public helpers)
--   5. recreate all policies referencing internal helpers (verbatim from
--      schema.sql)
--   6. drop the old public helper functions
--   7. re-assert function grants (self-contained)
--
-- Idempotent: safe to run more than once.
-- ============================================================================

-- 0. Legacy-upgrade hygiene --------------------------------------------------
-- A database built from the current schema.sql already has all of this; the
-- statements exist so this migration also hardens an older deployment that
-- predates the function-privilege work. set_updated_at is a trivial BEFORE
-- UPDATE body (new.updated_at := now()) — it only writes a column on a row the
-- invoking role is already allowed to update, so SECURITY DEFINER is
-- unnecessary there.
alter function public.handle_new_user() set search_path = '';
alter function public.set_updated_at() security invoker set search_path = '';
alter function public.create_organization_with_owner(text, text, text) set search_path = '';
alter function public.get_invite_by_token(uuid) set search_path = '';
alter function public.accept_organization_invite(uuid) set search_path = '';
alter function public.leave_organization(uuid) set search_path = '';
-- The six RPCs that called get_user_org_role are recreated below and already
-- carry `set search_path = ''`.

-- 1. Internal schema ---------------------------------------------------------
create schema if not exists internal;
revoke all on schema internal from public, anon;
grant usage on schema internal to authenticated;

-- 2. Internal helper functions ----------------------------------------------
create or replace function internal.is_org_member(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = check_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function internal.get_user_org_role(check_org_id uuid)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select m.role
  from public.organization_members m
  where m.organization_id = check_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
  limit 1;
$$;

create or replace function internal.is_org_admin(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select internal.get_user_org_role(check_org_id) in ('owner', 'admin');
$$;

create or replace function internal.is_org_viewer(check_org_id uuid)
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select internal.get_user_org_role(check_org_id) = 'viewer';
$$;

-- 3. Recreate the RPCs that called public.get_user_org_role ------------------
create or replace function public.create_organization_invite(
  p_org_id uuid,
  p_email text default '',
  p_role text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text := internal.get_user_org_role(p_org_id);
  invite_token uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role is null or caller_role not in ('owner', 'admin') then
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

create or replace function public.revoke_organization_invite(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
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

  if coalesce(internal.get_user_org_role(inv_record.organization_id), '') not in ('owner', 'admin') then
    raise exception 'Only owners and admins can revoke invitations';
  end if;

  update public.organization_invites
  set revoked_at = now()
  where id = inv_record.id;

  return true;
end;
$$;

create or replace function public.update_org_member_role(
  p_org_id uuid,
  p_target_user_id uuid,
  p_new_role text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text := internal.get_user_org_role(p_org_id);
  target_role text;
  owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role is null or caller_role not in ('owner', 'admin') then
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

create or replace function public.remove_org_member(
  p_org_id uuid,
  p_target_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text := internal.get_user_org_role(p_org_id);
  target_role text;
  owner_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role is null or caller_role not in ('owner', 'admin') then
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

create or replace function public.delete_organization(p_org_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if coalesce(internal.get_user_org_role(p_org_id), '') != 'owner' then
    raise exception 'Only the organization owner can delete it';
  end if;

  delete from public.organizations where id = p_org_id;
  return true;
end;
$$;

create or replace function public.update_organization(
  p_org_id uuid,
  p_name text default null,
  p_description text default null,
  p_currency text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text := internal.get_user_org_role(p_org_id);
  base_slug text;
  candidate_slug text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if caller_role is null or caller_role not in ('owner', 'admin') then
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

-- accept_organization_invite: defense-in-depth — never grants owner/admin even
-- if an invite row were tampered with to carry an elevated role. Identity
-- always comes from auth.uid(); there is no client-supplied user_id.
create or replace function public.accept_organization_invite(p_token uuid)
returns json
language plpgsql
security definer
set search_path = ''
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

  if granted_role not in ('member', 'viewer') then
    return json_build_object('success', false, 'error', 'Invitation role is not allowed');
  end if;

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

-- 4. Drop every RLS policy on the tenant tables ------------------------------
-- (their expressions reference the old public helpers and must be rebuilt)
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'profiles', 'organizations', 'organization_members', 'organization_invites',
    'projects', 'transactions', 'transaction_splits', 'project_notes', 'tasks',
    'calendar_events', 'calendar_integrations', 'account_mappings',
    'export_batches', 'activity', 'attachments', 'settlements'
  ] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- 5. Recreate policies referencing internal helpers --------------------------
-- (verbatim from supabase/schema.sql)

-- 1. Profiles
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

create policy "Profiles: insert own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

create policy "Profiles: update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 2. Organizations
create policy "Organizations: select member"
  on public.organizations for select to authenticated
  using (internal.is_org_member(id));

create policy "Organizations: insert own"
  on public.organizations for insert to authenticated
  with check (created_by = auth.uid());

-- 3. Organization Members
create policy "Members: select self or org member"
  on public.organization_members for select to authenticated
  using (user_id = auth.uid() or internal.is_org_member(organization_id));

-- 4. Organization Invites
create policy "Invites: select for owners/admins"
  on public.organization_invites for select to authenticated
  using (internal.is_org_admin(organization_id));

-- 5. Projects
create policy "Projects: select member"
  on public.projects for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Projects: insert non-viewer"
  on public.projects for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Projects: update non-viewer"
  on public.projects for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Projects: delete owner/admin"
  on public.projects for delete to authenticated
  using (internal.is_org_admin(organization_id));

-- 6. Transactions
create policy "Transactions: select member"
  on public.transactions for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Transactions: insert non-viewer"
  on public.transactions for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Transactions: update non-viewer"
  on public.transactions for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Transactions: delete owner/admin"
  on public.transactions for delete to authenticated
  using (internal.is_org_admin(organization_id));

-- 7. Transaction Splits
create policy "Splits: select via parent tx"
  on public.transaction_splits for select to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id and internal.is_org_member(t.organization_id)
  ));

create policy "Splits: insert non-viewer"
  on public.transaction_splits for insert to authenticated
  with check (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and internal.is_org_member(t.organization_id)
      and internal.is_org_viewer(t.organization_id) = false
  ));

create policy "Splits: update non-viewer"
  on public.transaction_splits for update to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and internal.is_org_member(t.organization_id)
      and internal.is_org_viewer(t.organization_id) = false
  ));

create policy "Splits: delete non-viewer"
  on public.transaction_splits for delete to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_id
      and internal.is_org_member(t.organization_id)
      and internal.is_org_viewer(t.organization_id) = false
  ));

-- 8. Project Notes
create policy "Notes: select member"
  on public.project_notes for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Notes: write non-viewer"
  on public.project_notes for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Notes: update non-viewer"
  on public.project_notes for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Notes: delete non-viewer"
  on public.project_notes for delete to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 9. Tasks
create policy "Tasks: select member"
  on public.tasks for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Tasks: insert non-viewer"
  on public.tasks for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Tasks: update non-viewer"
  on public.tasks for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Tasks: delete non-viewer"
  on public.tasks for delete to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 10. Calendar Events
create policy "Events: select member"
  on public.calendar_events for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Events: insert non-viewer"
  on public.calendar_events for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Events: update non-viewer"
  on public.calendar_events for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Events: delete non-viewer"
  on public.calendar_events for delete to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 11. Calendar Integrations
create policy "Calendar integrations: own row only"
  on public.calendar_integrations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 12. Account Mappings
create policy "Mappings: select member"
  on public.account_mappings for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Mappings: insert non-viewer"
  on public.account_mappings for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Mappings: update non-viewer"
  on public.account_mappings for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Mappings: delete non-viewer"
  on public.account_mappings for delete to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 13. Export Batches
create policy "Export batches: select member"
  on public.export_batches for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Export batches: insert non-viewer"
  on public.export_batches for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 14. Activity
create policy "Activity: select member"
  on public.activity for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Activity: insert non-viewer"
  on public.activity for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 15. Attachments
create policy "Attachments: select member"
  on public.attachments for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Attachments: insert non-viewer"
  on public.attachments for insert to authenticated
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Attachments: update non-viewer"
  on public.attachments for update to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  with check (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

create policy "Attachments: delete non-viewer"
  on public.attachments for delete to authenticated
  using (internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false);

-- 16. Settlements
create policy "Settlements: select org member"
  on public.settlements for select to authenticated
  using (internal.is_org_member(organization_id));

create policy "Settlements: insert non-viewer"
  on public.settlements for insert to authenticated
  with check (
    internal.is_org_member(organization_id)
    and internal.is_org_viewer(organization_id) = false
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

-- 6. Drop the old public helpers ---------------------------------------------
drop function if exists public.is_org_member(uuid);
drop function if exists public.get_user_org_role(uuid);
drop function if exists public.is_org_admin(uuid);
drop function if exists public.is_org_viewer(uuid);

-- 7. Re-assert grants (self-contained) ---------------------------------------
-- Trigger functions: never API-callable.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Internal RLS helpers: not Data-API exposed; authenticated keeps EXECUTE for
-- RLS policy evaluation (required, see header comment).
revoke all on function internal.is_org_member(uuid) from public, anon;
revoke all on function internal.is_org_admin(uuid) from public, anon;
revoke all on function internal.is_org_viewer(uuid) from public, anon;
revoke all on function internal.get_user_org_role(uuid) from public, anon, authenticated;

grant execute on function internal.is_org_member(uuid) to authenticated;
grant execute on function internal.is_org_admin(uuid) to authenticated;
grant execute on function internal.is_org_viewer(uuid) to authenticated;

-- Application RPCs: authenticated only.
revoke all on function public.create_organization_with_owner(text, text, text) from public, anon;
revoke all on function public.create_organization_invite(uuid, text, text) from public, anon;
revoke all on function public.accept_organization_invite(uuid) from public, anon;
revoke all on function public.revoke_organization_invite(uuid) from public, anon;
revoke all on function public.update_org_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_org_member(uuid, uuid) from public, anon;
revoke all on function public.leave_organization(uuid) from public, anon;
revoke all on function public.delete_organization(uuid) from public, anon;
revoke all on function public.update_organization(uuid, text, text, text) from public, anon;

grant execute on function public.create_organization_with_owner(text, text, text) to authenticated;
grant execute on function public.create_organization_invite(uuid, text, text) to authenticated;
grant execute on function public.accept_organization_invite(uuid) to authenticated;
grant execute on function public.revoke_organization_invite(uuid) to authenticated;
grant execute on function public.update_org_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_org_member(uuid, uuid) to authenticated;
grant execute on function public.leave_organization(uuid) to authenticated;
grant execute on function public.delete_organization(uuid) to authenticated;
grant execute on function public.update_organization(uuid, text, text, text) to authenticated;

-- Join-page preview lookup: the ONLY anon surface.
revoke all on function public.get_invite_by_token(uuid) from public;
grant execute on function public.get_invite_by_token(uuid) to anon, authenticated;
