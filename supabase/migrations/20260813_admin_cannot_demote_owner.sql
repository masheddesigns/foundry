-- ============================================================================
-- FOUNDRY — Security: admins must not change an owner's role
--
-- Previously update_org_member_role only blocked admins from GRANTING
-- owner/admin, so an admin could DEMOTE an owner to member/viewer (privilege
-- escalation) whenever the org had more than one owner. This closes that gap:
-- an admin may never modify an owner's role; only an owner may do so.
-- ============================================================================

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

  -- Admins may not change an owner's role (prevents privilege escalation).
  if caller_role = 'admin' and target_role = 'owner' then
    raise exception 'Admins cannot change an owner''s role';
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

-- Public wrapper is unchanged (delegates to internal), but re-assert grants for safety.
revoke all on function internal.update_org_member_role(uuid, uuid, text) from public, anon;
grant execute on function internal.update_org_member_role(uuid, uuid, text) to authenticated;
