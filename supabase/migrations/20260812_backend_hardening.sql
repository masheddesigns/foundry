-- ============================================================================
-- FOUNDRY — Backend hardening: fix race conditions + split_balances view
-- ============================================================================

-- Fix 1: split_balances view must exclude reversed settlements.
-- The authoritative formula is:
--   outstanding = amount - SUM(confirmed, non-reversed settlements)
drop view if exists public.split_balances;
create view public.split_balances
  with (security_invoker = true) as
select
  s.id as split_id,
  s.transaction_id,
  t.organization_id,
  t.paid_by,
  s.profile_id,
  s.amount,
  coalesce(sum(st.amount) filter (where st.status = 'confirmed' and st.reversed_at is null), 0) as settled_amount,
  s.amount - coalesce(sum(st.amount) filter (where st.status = 'confirmed' and st.reversed_at is null), 0) as outstanding,
  (coalesce(sum(st.amount) filter (where st.status = 'confirmed' and st.reversed_at is null), 0) >= s.amount) as is_settled
from public.transaction_splits s
join public.transactions t on t.id = s.transaction_id
left join public.settlements st on st.split_id = s.id
group by s.id, s.transaction_id, t.organization_id, t.paid_by, s.profile_id, s.amount;

-- Fix 2: settle_up — add FOR UPDATE row locking to prevent concurrent
-- double-settling of the same split. Two concurrent settle_up or settle_all
-- calls could compute outstanding before either commits, both seeing the
-- same balance and both inserting. FOR UPDATE serializes access.
create or replace function internal.settle_up(
  p_org_id uuid, p_creditor_id uuid, p_split_ids uuid[]
) returns jsonb as $_$
declare
  v_caller uuid := auth.uid(); v_sid uuid; v_out numeric; v_ids uuid[]:='{}'; v_sum numeric:=0; v_n integer:=0;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id),false) is not true then
    raise exception 'Not a member'; end if;
  if internal.is_org_viewer(p_org_id) is true then raise exception 'Viewers cannot record settlements'; end if;

  -- Lock all target splits to serialize concurrent settle_up/settle_all calls
  perform 1 from public.transaction_splits sp where sp.id = any(p_split_ids) for update;

  foreach v_sid in array p_split_ids loop
    select sp.amount - coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0)
    into v_out from public.transaction_splits sp
    join public.transactions t on t.id=sp.transaction_id
    left join public.settlements st on st.split_id=sp.id
    where sp.id=v_sid and sp.profile_id=v_caller and t.organization_id=p_org_id
      and t.scope='project' and t.deleted_at is null
    group by sp.id,sp.amount;
    if v_out is null or v_out <= 0 then raise exception 'Split % has no outstanding balance', v_sid; end if;

    insert into public.settlements(organization_id,transaction_id,split_id,payer_user_id,payee_user_id,amount,method,status,marked_by,marked_at)
    select t.organization_id,sp.transaction_id,sp.id,v_caller,p_creditor_id,v_out,'upi','confirmed',v_caller,now()
    from public.transaction_splits sp join public.transactions t on t.id=sp.transaction_id where sp.id=v_sid
    returning id into v_sid;
    v_ids := array_append(v_ids, v_sid); v_sum := v_sum + v_out; v_n := v_n + 1;
  end loop;
  if v_n=0 then raise exception 'No valid splits'; end if;
  return jsonb_build_object('settled_count',v_n,'total_amount',v_sum,'settlement_ids',to_jsonb(v_ids));
end;
$_$ language plpgsql security definer set search_path = '';

-- Fix 3: settle_all — same FOR UPDATE lock on candidate splits.
-- Lock ALL outstanding splits of the caller BEFORE computing allocation
-- so that concurrent settle_up/settle_all calls are serialized.
create or replace function internal.settle_all(p_org_id uuid) returns jsonb as $_$
declare
  v_caller uuid := auth.uid(); v_net numeric; v_simp record; v_split record;
  v_out numeric; v_alloc numeric; v_rem numeric; v_res jsonb[]:='{}'; v_ri integer:=0;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id),false) is not true then raise exception 'Not a member'; end if;
  if internal.is_org_viewer(p_org_id) is true then raise exception 'Viewers cannot settle'; end if;

  -- Lock all candidate splits to serialize concurrent settle calls
  perform 1 from public.transaction_splits sp
  join public.transactions t on t.id=sp.transaction_id
  where sp.profile_id=v_caller and t.organization_id=p_org_id
    and t.scope='project' and t.type='expense' and t.deleted_at is null
    and sp.amount - coalesce(
      (select sum(st.amount) from public.settlements st
       where st.split_id=sp.id and st.status='confirmed' and st.reversed_at is null), 0
    ) > 0
  for update;

  -- Net balance invariant
  select coalesce(sum(case when t.paid_by=v_caller and sp.profile_id<>v_caller then
    sp.amount-coalesce(s.amt,0) when sp.profile_id=v_caller and t.paid_by<>v_caller then
    -(sp.amount-coalesce(s.amt,0)) else 0 end),0) into v_net
  from public.transaction_splits sp join public.transactions t on t.id=sp.transaction_id
  left join lateral (select coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) as amt
    from public.settlements st where st.split_id=sp.id) s on true
  where t.organization_id=p_org_id and t.scope='project' and t.type='expense' and t.deleted_at is null;

  if v_net >= -0.01 then return jsonb_build_object('total_amount',0,'creditors','[]'::jsonb); end if;

  for v_simp in select (o.value->>'to_id')::uuid as cid,(o.value->>'amount')::numeric as amt
    from jsonb_array_elements(internal.calculate_simplified_debt_graph(p_org_id)) o
    where (o.value->>'from_id')::uuid=v_caller order by amt desc
  loop
    v_rem := v_simp.amt;
    for v_split in
      select sp.id,sp.transaction_id,
        sp.amount-coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) as outstanding
      from public.transaction_splits sp join public.transactions t on t.id=sp.transaction_id
      left join public.settlements st on st.split_id=sp.id
      where sp.profile_id=v_caller and t.organization_id=p_org_id
        and t.scope='project' and t.type='expense' and t.deleted_at is null
      group by sp.id,sp.transaction_id,sp.amount
      having sp.amount-coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) > 0
      order by sp.amount-coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) desc, sp.id asc
    loop
      exit when v_rem <= 0.01;
      select sp.amount-coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0)
      into v_out from public.transaction_splits sp
      left join public.settlements st on st.split_id=sp.id where sp.id=v_split.id group by sp.id,sp.amount;
      if v_out <= 0 then continue; end if;
      v_alloc := least(v_rem, v_out);
      insert into public.settlements(organization_id,transaction_id,split_id,payer_user_id,payee_user_id,amount,method,status,marked_by,marked_at)
      select t.organization_id,sp.transaction_id,sp.id,v_caller,v_simp.cid,v_alloc,'upi','confirmed',v_caller,now()
      from public.transaction_splits sp join public.transactions t on t.id=sp.transaction_id where sp.id=v_split.id;
      v_rem := v_rem - v_alloc;
    end loop;
    if v_rem > 0.01 then raise exception 'Insufficient splits for creditor % (% remaining)', v_simp.cid, v_rem; end if;
    v_ri := v_ri+1; v_res[v_ri] := jsonb_build_object('creditor_id',v_simp.cid,'amount',v_simp.amt);
  end loop;
  return jsonb_build_object('total_amount',abs(v_net),'creditors',to_jsonb(v_res));
end;
$_$ language plpgsql security definer set search_path = '';

grant select on public.split_balances to authenticated;
