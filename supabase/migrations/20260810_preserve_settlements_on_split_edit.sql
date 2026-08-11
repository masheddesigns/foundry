-- ============================================================================
-- FOUNDRY — 2026-08-10: Preserve settlement history when editing splits
--
-- Editing a transaction that had settlements used to delete every split
-- (ON DELETE CASCADE) and re-insert fresh ones, silently wiping all settlement
-- rows. This migration adds a hardened SECURITY DEFINER RPC that performs the
-- split replacement atomically and re-points settlements from the old split ids
-- to the new ones by profile, so settlement history survives edits. Removing a
-- split that still carries settlement rows is rejected outright — no silent
-- data loss in either direction.
--
-- Security model mirrors final_security_definer_api_boundary.sql: all logic in
-- internal.replace_transaction_splits (DEFINER, search_path ''), a thin
-- SECURITY INVOKER public wrapper, authorization re-checked inside the definer
-- (org membership + non-viewer), and EXECUTE revoked from public/anon with
-- explicit grants to authenticated only.
-- ============================================================================

create or replace function internal.replace_transaction_splits(
  p_transaction_id uuid,
  p_splits jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := auth.uid();
  v_org_id uuid;
  v_row record;
begin
  if v_caller_id is null then
    raise exception 'Not authenticated';
  end if;

  select organization_id into v_org_id
  from public.transactions
  where id = p_transaction_id;

  if v_org_id is null then
    raise exception 'Transaction not found';
  end if;

  if coalesce(internal.is_org_member(v_org_id), false) is not true then
    raise exception 'You are not a member of this organization';
  end if;
  if internal.is_org_viewer(v_org_id) is true then
    raise exception 'Viewers cannot edit transactions';
  end if;

  if p_splits is null or jsonb_typeof(p_splits) <> 'array' then
    raise exception 'Splits must be a JSON array';
  end if;

  -- Stage and validate the incoming split list. Each profile may appear at most
  -- once per transaction (mirrors how the app writes splits). Temp tables are
  -- dropped defensively so repeated calls inside one transaction stay safe.
  drop table if exists tmp_new_splits;
  create temp table tmp_new_splits (
    profile_id uuid primary key,
    amount numeric(14, 2) not null,
    percentage numeric(14, 2),
    is_settled boolean not null default false
  ) on commit drop;

  for v_row in
    select
      (split.value ->> 'profile_id')::uuid as profile_id,
      (split.value ->> 'amount')::numeric as amount,
      (split.value ->> 'percentage')::numeric as percentage,
      coalesce((split.value ->> 'is_settled')::boolean, false) as is_settled
    from jsonb_array_elements(p_splits) as split
  loop
    if v_row.profile_id is null then
      raise exception 'Split profile is required';
    end if;
    if v_row.amount is null or v_row.amount <= 0 then
      raise exception 'Split amount must be a positive number';
    end if;
    insert into tmp_new_splits (profile_id, amount, percentage, is_settled)
    values (v_row.profile_id, v_row.amount, v_row.percentage, v_row.is_settled)
    on conflict (profile_id) do nothing;
    if not found then
      raise exception 'A profile can only appear once per transaction';
    end if;
  end loop;

  -- Snapshot the current split ids for this transaction.
  drop table if exists tmp_old_splits;
  create temp table tmp_old_splits as
    select id, profile_id
    from public.transaction_splits
    where transaction_id = p_transaction_id;

  -- Reject removing a split that still carries settlement rows. Re-pointing
  -- re-links by profile, so a settlement-bearing split must survive as a split
  -- for the same profile.
  for v_row in
    select sp.profile_id, count(st.id) as settlement_count
    from tmp_old_splits sp
    left join public.settlements st on st.split_id = sp.id
    group by sp.profile_id
  loop
    if v_row.settlement_count > 0
       and not exists (select 1 from tmp_new_splits n where n.profile_id = v_row.profile_id) then
      raise exception 'Cannot remove a split that has settlement history on it; settle or delete it first';
    end if;
  end loop;

  -- Reject amount decreases that would orphan confirmed settlement money:
  -- a new split amount must be >= the total confirmed settlements on that
  -- profile's old splits so no settlement exceeds its parent split.
  for v_row in
    select n.profile_id, n.amount as new_amount,
           coalesce(sum(st.amount) filter (where st.status = 'confirmed'), 0) as settled_total
    from tmp_new_splits n
    join tmp_old_splits os on os.profile_id = n.profile_id
    left join public.settlements st on st.split_id = os.id
    group by n.profile_id, n.amount
  loop
    if v_row.settled_total > 0 and v_row.new_amount < v_row.settled_total then
      raise exception 'Cannot reduce a settled split below its confirmed settlement total (₹%). Reverse or adjust the settlement first.',
        v_row.settled_total;
    end if;
  end loop;

  -- Insert the new splits (fresh ids).
  insert into public.transaction_splits (transaction_id, profile_id, amount, percentage, is_settled)
  select p_transaction_id, profile_id, amount, percentage, is_settled
  from tmp_new_splits;

  -- Re-point settlements from the old split ids to the new ones by profile.
  update public.settlements st
  set split_id = map.new_id
  from (
    select os.id as old_id, ns.id as new_id
    from tmp_old_splits os
    join tmp_new_splits t on t.profile_id = os.profile_id
    join public.transaction_splits ns
      on ns.transaction_id = p_transaction_id
     and ns.profile_id = t.profile_id
  ) map
  where st.split_id = map.old_id;

  -- Drop the old splits. Any settlement rows still pointing at them would be
  -- cascade-deleted, but validation above guarantees none exist.
  delete from public.transaction_splits sp
  where sp.id in (select id from tmp_old_splits);

  -- Recompute is_settled for every split of the transaction. The settlements
  -- trigger only fires for the re-pointed split; a recompute here keeps every
  -- split (including the payer's own share) truthful immediately, instead of
  -- reflecting whatever the client passed in.
  update public.transaction_splits ts
  set is_settled = (
    ts.profile_id = t.paid_by
    or coalesce((
      select sum(st.amount) from public.settlements st
      where st.split_id = ts.id and st.status = 'confirmed'
    ), 0) >= ts.amount
  )
  from public.transactions t
  where ts.transaction_id = p_transaction_id
    and t.id = p_transaction_id;

  return true;
end;
$$;

create or replace function public.replace_transaction_splits(
  p_transaction_id uuid,
  p_splits jsonb
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select internal.replace_transaction_splits(p_transaction_id, p_splits);
$$;

-- Internal implementation: no public/anon surface.
revoke all on function internal.replace_transaction_splits(uuid, jsonb) from public, anon;

-- Public wrapper: no public/anon surface.
revoke all on function public.replace_transaction_splits(uuid, jsonb) from public, anon;

-- Internal implementation (required for the INVOKER-wrapper call chain).
grant execute on function internal.replace_transaction_splits(uuid, jsonb) to authenticated;

-- Public wrapper called via supabase.rpc() (see lib/data.ts updateTransaction).
grant execute on function public.replace_transaction_splits(uuid, jsonb) to authenticated;
