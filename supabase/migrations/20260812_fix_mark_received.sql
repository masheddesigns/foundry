-- ============================================================================
-- FOUNDRY — Fix settle_up: support mark-as-received (creditor-side settlement)
--
-- The settle_up RPC previously hardcoded payer_user_id = auth.uid(), which
-- only works when the debtor (person who owes) is the caller. When the
-- creditor calls settle_up via "Mark as Received", the payer must be the
-- debtor, not auth.uid(). This change adds an optional p_payer_id parameter.
-- When NULL (default): payer = auth.uid() (existing settle-up behavior).
-- When provided: payer = p_payer_id (mark-as-received behavior).
-- ============================================================================

create or replace function internal.settle_up(
  p_org_id      uuid,
  p_creditor_id uuid,
  p_split_ids   uuid[],
  p_payer_id    uuid default null
) returns jsonb as $_$
declare
  v_caller uuid := auth.uid();
  v_sid uuid;
  v_out numeric;
  v_ids uuid[]:='{}';
  v_sum numeric:=0;
  v_n integer:=0;
  v_payer uuid;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id),false) is not true then
    raise exception 'Not a member'; end if;
  if internal.is_org_viewer(p_org_id) is true then raise exception 'Viewers cannot record settlements'; end if;

  -- Determine payer: if p_payer_id is set (mark-as-received), validate
  -- that the provided payer is an org member. Otherwise use caller.
  v_payer := coalesce(p_payer_id, v_caller);
  if v_payer <> v_caller and coalesce(internal.is_org_member(p_org_id), false) is not true then
    -- Re-verify that the provided payer is a valid org member
    perform 1 from public.organization_members
    where organization_id = p_org_id and user_id = v_payer and status = 'active';
    if not found then
      raise exception 'Provided payer is not an active member of this organization';
    end if;
  end if;

  -- Lock all target splits to serialize concurrent settle_up/settle_all calls
  perform 1 from public.transaction_splits sp where sp.id = any(p_split_ids) for update;

  foreach v_sid in array p_split_ids loop
    select sp.amount - coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0)
    into v_out from public.transaction_splits sp
    join public.transactions t on t.id=sp.transaction_id
    left join public.settlements st on st.split_id=sp.id
    where sp.id=v_sid and sp.profile_id=v_payer and t.organization_id=p_org_id
      and t.scope='project' and t.deleted_at is null
    group by sp.id,sp.amount;
    if v_out is null or v_out <= 0 then raise exception 'Split % has no outstanding balance', v_sid; end if;

    insert into public.settlements(organization_id,transaction_id,split_id,payer_user_id,payee_user_id,amount,method,status,marked_by,marked_at)
    select t.organization_id,sp.transaction_id,sp.id,v_payer,p_creditor_id,v_out,'upi','confirmed',v_caller,now()
    from public.transaction_splits sp join public.transactions t on t.id=sp.transaction_id where sp.id=v_sid
    returning id into v_sid;
    v_ids := array_append(v_ids, v_sid); v_sum := v_sum + v_out; v_n := v_n + 1;
  end loop;
  if v_n=0 then raise exception 'No valid splits'; end if;
  return jsonb_build_object('settled_count',v_n,'total_amount',v_sum,'settlement_ids',to_jsonb(v_ids));
end;
$_$ language plpgsql security definer set search_path = '';

-- Update public wrapper with new parameter
create or replace function public.settle_up(
  p_org_id uuid, p_creditor_id uuid, p_split_ids uuid[], p_payer_id uuid default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select internal.settle_up(p_org_id, p_creditor_id, p_split_ids, p_payer_id);
$$;

-- Update privileges
revoke all on function internal.settle_up(uuid,uuid,uuid[],uuid) from public, anon;
revoke all on function public.settle_up(uuid,uuid,uuid[],uuid) from public, anon;
grant execute on function internal.settle_up(uuid,uuid,uuid[],uuid) to authenticated;
grant execute on function public.settle_up(uuid,uuid,uuid[],uuid) to authenticated;
