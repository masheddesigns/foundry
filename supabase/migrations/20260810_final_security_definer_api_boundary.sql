-- ============================================================================
-- FINAL SECURITY DEFINER API BOUNDARY
--
-- Moves the ten privileged SECURITY DEFINER implementations out of the
-- PostgREST-exposed `public` schema into the private `internal` schema, and
-- replaces the public functions with SECURITY INVOKER wrappers that delegate
-- to them with identical arguments and return types.
--
-- Target architecture:
--     PostgREST/public API
--         ↓
--     public.<fn>  SECURITY INVOKER wrapper
--         ↓
--     internal.<fn>  SECURITY DEFINER implementation
--         ↓
--     tables / RLS
--
-- This eliminates the anon/authenticated_security_definer_function_executable
-- advisor warnings WITHOUT converting the privileged functions to INVOKER:
-- all authorization (auth.uid(), org membership, owner/admin checks, NULL-safe
-- gates, last-owner protection, invitation validation, role restrictions)
-- stays inside the SECURITY DEFINER implementations, which run as the function
-- owner exactly as before. RLS policies, triggers and behavior are untouched.
--
-- Verified empirically on PostgreSQL 16: an SECURITY INVOKER wrapper that
-- calls an SECURITY DEFINER function in another schema requires the CALLER to
-- have EXECUTE on the internal function (the wrapper runs as its caller), so
-- `authenticated` (and `anon` for the pre-auth invite preview) keep minimal
-- EXECUTE grants on the internal implementations. Those grants are not an API
-- surface: `internal` is not in pgrst.db_schemas and PostgREST only routes
-- /rest/v1/rpc to exposed schemas.
--
-- Idempotent: safe to run more than once, and safe on a database that already
-- has this layout (fresh schema.sql) or the previous layout (public DEFINER).
-- ============================================================================

-- 1. Internal schema + usage -------------------------------------------------
-- anon needs USAGE on `internal` so the SECURITY INVOKER public wrapper for
-- get_invite_by_token can delegate as the anon caller. anon EXECUTE is granted
-- ONLY on internal.get_invite_by_token (see section 4), so the reachable
-- surface is unchanged: get_invite_by_token is still the sole anon entry point.
create schema if not exists internal;
revoke all on schema internal from public, anon;
grant usage on schema internal to authenticated;
grant usage on schema internal to anon;

-- 2. Internal privileged implementations (SECURITY DEFINER) ------------------
-- Bodies are byte-identical to the previous public definitions, fully
-- qualified, search_path locked, NULL-safe gates preserved.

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

  return org_id;
end;
$$;

create or replace function internal.create_organization_invite(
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

create or replace function internal.get_invite_by_token(p_token uuid)
returns json
language plpgsql
security definer
set search_path = ''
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

create or replace function internal.accept_organization_invite(p_token uuid)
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

create or replace function internal.revoke_organization_invite(p_token uuid)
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

create or replace function internal.update_org_member_role(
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

create or replace function internal.remove_org_member(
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

create or replace function internal.leave_organization(p_org_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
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

create or replace function internal.delete_organization(p_org_id uuid)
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

create or replace function internal.update_organization(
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

-- 3. Public SECURITY INVOKER wrappers ----------------------------------------
-- Delegates with identical arguments and return types. All logic stays in the
-- internal implementations.

create or replace function public.create_organization_with_owner(
  p_name text,
  p_description text default null,
  p_currency text default 'INR'
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select internal.create_organization_with_owner(p_name, p_description, p_currency);
$$;

create or replace function public.create_organization_invite(
  p_org_id uuid,
  p_email text default '',
  p_role text default 'member'
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select internal.create_organization_invite(p_org_id, p_email, p_role);
$$;

create or replace function public.get_invite_by_token(p_token uuid)
returns json
language sql
security invoker
set search_path = ''
stable
as $$
  select internal.get_invite_by_token(p_token);
$$;

create or replace function public.accept_organization_invite(p_token uuid)
returns json
language sql
security invoker
set search_path = ''
as $$
  select internal.accept_organization_invite(p_token);
$$;

create or replace function public.revoke_organization_invite(p_token uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.revoke_organization_invite(p_token);
$$;

create or replace function public.update_org_member_role(
  p_org_id uuid,
  p_target_user_id uuid,
  p_new_role text
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.update_org_member_role(p_org_id, p_target_user_id, p_new_role);
$$;

create or replace function public.remove_org_member(
  p_org_id uuid,
  p_target_user_id uuid
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.remove_org_member(p_org_id, p_target_user_id);
$$;

create or replace function public.leave_organization(p_org_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.leave_organization(p_org_id);
$$;

create or replace function public.delete_organization(p_org_id uuid)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.delete_organization(p_org_id);
$$;

create or replace function public.update_organization(
  p_org_id uuid,
  p_name text default null,
  p_description text default null,
  p_currency text default null
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.update_organization(p_org_id, p_name, p_description, p_currency);
$$;

-- 4. Function privileges (idempotent) ----------------------------------------

-- Trigger functions: never API-callable.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- RLS helpers.
revoke all on function internal.is_org_member(uuid) from public, anon;
revoke all on function internal.get_user_org_role(uuid) from public, anon, authenticated;
revoke all on function internal.is_org_admin(uuid) from public, anon;
revoke all on function internal.is_org_viewer(uuid) from public, anon;

-- Public wrappers: no public/anon surface except the pre-auth preview.
revoke all on function public.create_organization_with_owner(text, text, text) from public, anon;
revoke all on function public.create_organization_invite(uuid, text, text) from public, anon;
revoke all on function public.accept_organization_invite(uuid) from public, anon;
revoke all on function public.revoke_organization_invite(uuid) from public, anon;
revoke all on function public.update_org_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_org_member(uuid, uuid) from public, anon;
revoke all on function public.leave_organization(uuid) from public, anon;
revoke all on function public.delete_organization(uuid) from public, anon;
revoke all on function public.update_organization(uuid, text, text, text) from public, anon;
revoke all on function public.get_invite_by_token(uuid) from public;

-- Internal implementations: no public/anon surface except the pre-auth preview
-- internal (needed because the anon wrapper delegates as anon).
revoke all on function internal.create_organization_with_owner(text, text, text) from public, anon;
revoke all on function internal.create_organization_invite(uuid, text, text) from public, anon;
revoke all on function internal.get_invite_by_token(uuid) from public;
revoke all on function internal.accept_organization_invite(uuid) from public, anon;
revoke all on function internal.revoke_organization_invite(uuid) from public, anon;
revoke all on function internal.update_org_member_role(uuid, uuid, text) from public, anon;
revoke all on function internal.remove_org_member(uuid, uuid) from public, anon;
revoke all on function internal.leave_organization(uuid) from public, anon;
revoke all on function internal.delete_organization(uuid) from public, anon;
revoke all on function internal.update_organization(uuid, text, text, text) from public, anon;

-- RLS helpers used directly in policies.
grant execute on function internal.is_org_member(uuid) to authenticated;
grant execute on function internal.is_org_admin(uuid) to authenticated;
grant execute on function internal.is_org_viewer(uuid) to authenticated;

-- Internal implementations (required for the INVOKER-wrapper call chain).
grant execute on function internal.create_organization_with_owner(text, text, text) to authenticated;
grant execute on function internal.create_organization_invite(uuid, text, text) to authenticated;
grant execute on function internal.accept_organization_invite(uuid) to authenticated;
grant execute on function internal.revoke_organization_invite(uuid) to authenticated;
grant execute on function internal.update_org_member_role(uuid, uuid, text) to authenticated;
grant execute on function internal.remove_org_member(uuid, uuid) to authenticated;
grant execute on function internal.leave_organization(uuid) to authenticated;
grant execute on function internal.delete_organization(uuid) to authenticated;
grant execute on function internal.update_organization(uuid, text, text, text) to authenticated;
grant execute on function internal.get_invite_by_token(uuid) to anon, authenticated;

-- Public wrappers called via supabase.rpc() (see lib/data.ts).
grant execute on function public.create_organization_with_owner(text, text, text) to authenticated;
grant execute on function public.create_organization_invite(uuid, text, text) to authenticated;
grant execute on function public.accept_organization_invite(uuid) to authenticated;
grant execute on function public.revoke_organization_invite(uuid) to authenticated;
grant execute on function public.update_org_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_org_member(uuid, uuid) to authenticated;
grant execute on function public.leave_organization(uuid) to authenticated;
grant execute on function public.delete_organization(uuid) to authenticated;
grant execute on function public.update_organization(uuid, text, text, text) to authenticated;
grant execute on function public.get_invite_by_token(uuid) to anon, authenticated;
