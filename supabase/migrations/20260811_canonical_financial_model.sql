-- ============================================================================
-- FOUNDRY — Canonical financial model v2.0.0
-- ============================================================================

-- 1. SCHEMA COLUMNS =========================================================

alter table public.transactions
  add column if not exists scope text not null default 'project'
    constraint transactions_scope_check check (scope in ('personal','project')),
  add column if not exists split_mode text
    constraint transactions_split_mode_check check (split_mode in ('equal','percentage','shares','exact')),
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null;

alter table public.transaction_splits
  add column if not exists shares integer
    constraint transaction_splits_shares_check check (shares > 0),
  add column if not exists split_type text not null default 'amount'
    constraint transaction_splits_split_type_check check (split_type in ('amount','percentage','shares'));

alter table public.settlements
  add column if not exists reversed_at timestamptz,
  add column if not exists reversed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reversal_note text;

-- 2. RLS — REPLACE TRANSACTION POLICIES ======================================

drop policy if exists "Transactions: select member" on public.transactions;
create policy "Transactions: select member" on public.transactions for select to authenticated
using (
  (scope = 'project' and internal.is_org_member(organization_id))
  or (scope = 'personal' and paid_by = auth.uid())
);

drop policy if exists "Transactions: insert non-viewer" on public.transactions;
create policy "Transactions: insert non-viewer" on public.transactions for insert to authenticated
with check (
  (scope = 'project' and internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  or (scope = 'personal' and paid_by = auth.uid() and internal.is_org_member(organization_id))
);

drop policy if exists "Transactions: update non-viewer" on public.transactions;
create policy "Transactions: update non-viewer" on public.transactions for update to authenticated
using (
  (scope = 'project' and internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  or (scope = 'personal' and paid_by = auth.uid())
) with check (
  (scope = 'project' and internal.is_org_member(organization_id) and internal.is_org_viewer(organization_id) = false)
  or (scope = 'personal' and paid_by = auth.uid())
);

drop policy if exists "Transactions: delete owner/admin" on public.transactions;
drop policy if exists "Transactions: delete authorized" on public.transactions;
create policy "Transactions: delete authorized" on public.transactions for delete to authenticated
using (
  (scope = 'project' and internal.is_org_admin(organization_id))
  or (scope = 'personal' and paid_by = auth.uid())
);

-- 3. TRIGGERS ================================================================

create or replace function public.protect_settlement_immutability()
returns trigger as $_$
begin
  if new.reversed_at is distinct from old.reversed_at
     or new.reversed_by is distinct from old.reversed_by
     or new.reversal_note is distinct from old.reversal_note then
    if new.id <> old.id or new.organization_id <> old.organization_id
       or new.transaction_id <> old.transaction_id or new.split_id <> old.split_id
       or new.payer_user_id is distinct from old.payer_user_id
       or new.payee_user_id is distinct from old.payee_user_id
       or new.amount <> old.amount or new.method <> old.method
       or new.status <> old.status
       or new.marked_by is distinct from old.marked_by
       or new.marked_at <> old.marked_at
       or new.note is distinct from old.note
       or new.upi_txn_ref is distinct from old.upi_txn_ref
       or new.created_at <> old.created_at then
      raise exception 'Settlements are immutable except for reversal columns.';
    end if;
    return new;
  end if;
  raise exception 'Settlements are immutable. Use reverse_settlement() to mark as reversed.';
end;
$_$ language plpgsql security definer set search_path = '';

drop trigger if exists protect_settlement_immutability on public.settlements;
create trigger protect_settlement_immutability
  before update on public.settlements
  for each row execute function public.protect_settlement_immutability();

create or replace function public.prevent_deleting_settled_transactions()
returns trigger as $_$
begin
  if current_setting('foundry.org_delete', true) = 'true' then
    return old;
  end if;
  if exists (select 1 from public.settlements st where st.transaction_id = old.id) then
    raise exception 'Cannot delete a transaction with settlement history. Soft-delete it.';
  end if;
  return old;
end;
$_$ language plpgsql security definer set search_path = '';

drop trigger if exists prevent_deleting_settled_transactions on public.transactions;
create trigger prevent_deleting_settled_transactions
  before delete on public.transactions
  for each row execute function public.prevent_deleting_settled_transactions();

-- Update delete_organization to signal bypass
create or replace function internal.delete_organization(p_org_id uuid)
returns boolean as $_$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.get_user_org_role(p_org_id), '') != 'owner' then
    raise exception 'Only the organization owner can delete it';
  end if;
  perform set_config('foundry.org_delete', 'true', true);
  delete from public.organizations where id = p_org_id;
  return true;
end;
$_$ language plpgsql security definer set search_path = '';

-- 4. PRIVILEGES ==============================================================

revoke update on public.settlements from authenticated, service_role, anon, public;

-- 5. RPC: create_project_expense =============================================

create or replace function internal.create_project_expense(
  p_org_id uuid, p_project_id uuid, p_amount numeric, p_category text,
  p_paid_by uuid, p_split_mode text, p_splits jsonb,
  p_currency text default 'INR', p_description text default null,
  p_payment_method text default 'card', p_transaction_date timestamptz default now()
) returns jsonb as $_$
declare
  v_caller  uuid := auth.uid();
  v_tx_id   uuid;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id), false) is not true then
    raise exception 'Not a member of this organization'; end if;
  if internal.is_org_viewer(p_org_id) is true then
    raise exception 'Viewers cannot create transactions'; end if;
  if p_amount <= 0 then raise exception 'Amount must be positive'; end if;
  if p_split_mode not in ('equal','percentage','shares','exact') then
    raise exception 'Invalid split_mode: %', p_split_mode; end if;

  insert into public.transactions (organization_id,type,scope,project_id,amount,currency,category,description,paid_by,split_mode,payment_method,transaction_date,created_by)
  values (p_org_id,'expense','project',p_project_id,p_amount,p_currency,p_category,p_description,p_paid_by,p_split_mode,p_payment_method,p_transaction_date,v_caller)
  returning id into v_tx_id;

  perform internal.insert_validated_splits(v_tx_id, p_amount, p_split_mode, p_splits, p_paid_by);
  return internal.get_transaction_json(v_tx_id);
end;
$_$ language plpgsql security definer set search_path = '';

-- Helper: validate + insert splits for a transaction
create or replace function internal.insert_validated_splits(
  p_tx_id uuid, p_amount numeric, p_split_mode text, p_splits jsonb, p_paid_by uuid
) returns void as $_$
declare
  v_count integer := jsonb_array_length(p_splits);
  v_item  record;
  v_rn    integer := 0;
  v_amt   numeric;
  v_pct   numeric;
  v_shares integer;
  v_total numeric := 0;
  v_per   numeric;
  v_rem   numeric;
  v_stype text;
begin
  if v_count < 2 and p_split_mode != 'exact' then
    raise exception 'At least 2 splits required for % mode', p_split_mode; end if;

  -- Compute amounts per mode
  if p_split_mode = 'equal' then
    v_per := round(p_amount / v_count, 2);
    v_rem := p_amount - (v_per * (v_count - 1));
  elsif p_split_mode = 'percentage' then
    v_total := 0;
    for v_item in select s.value as v from jsonb_array_elements(p_splits) s loop
      v_pct := coalesce((v_item.v->>'percentage')::numeric, 0);
      v_total := v_total + v_pct;
    end loop;
    if abs(v_total - 100) > 0.01 then
      raise exception 'Percentages must sum to 100, got %', round(v_total,2); end if;
  elsif p_split_mode = 'shares' then
    v_total := 0;
    for v_item in select s.value as v from jsonb_array_elements(p_splits) s loop
      v_shares := (v_item.v->>'shares')::integer;
      if v_shares is null or v_shares <= 0 then
        raise exception 'Shares must be positive integers'; end if;
      v_total := v_total + v_shares;
    end loop;
    if v_total <= 0 then raise exception 'Total shares must be > 0'; end if;
    v_per := p_amount / v_total;
  end if;

  -- Insert splits
  v_rn := 0;
  v_total := 0;
  for v_item in select s.value as v from jsonb_array_elements(p_splits) s order by (s.value->>'profile_id')::text
  loop
    v_rn := v_rn + 1;
    declare
      v_pid uuid := (v_item.v->>'profile_id')::uuid;
    begin
      if v_pid is null then raise exception 'Split profile_id is required'; end if;

      if p_split_mode = 'equal' then
        v_amt := case when v_rn = v_count then v_rem else v_per end;
        v_stype := 'amount';
      elsif p_split_mode = 'percentage' then
        v_pct := (v_item.v->>'percentage')::numeric;
        v_amt := round(p_amount * v_pct / 100, 2);
        v_stype := 'percentage';
      elsif p_split_mode = 'shares' then
        v_shares := (v_item.v->>'shares')::integer;
        v_amt := round(v_per * v_shares, 2);
        v_stype := 'shares';
      else
        v_amt := (v_item.v->>'amount')::numeric;
        if v_amt is null or v_amt < 0 then
          raise exception 'Each split must have a non-negative amount in exact mode'; end if;
        v_stype := 'amount';
      end if;

      if p_split_mode in ('equal','shares','percentage') and v_rn = v_count then
        v_amt := v_amt + (p_amount - (v_total + v_amt));
      end if;
      if p_split_mode in ('equal','percentage','shares') then
        v_total := v_total + v_amt;
      end if;

      insert into public.transaction_splits (transaction_id,profile_id,amount,percentage,shares,split_type,is_settled)
      values (p_tx_id, v_pid, v_amt,
        case when p_split_mode='percentage' then v_pct else null end,
        case when p_split_mode='shares' then v_shares else null end,
        v_stype, v_pid = p_paid_by);
    end;
  end loop;

  -- Validate exact mode total
  if p_split_mode = 'exact' then
    select coalesce(sum(amount),0) into v_total from public.transaction_splits where transaction_id=p_tx_id;
    if abs(v_total - p_amount) > 0.02 then
      raise exception 'Split amounts do not match transaction total: % vs %', v_total, p_amount; end if;
  end if;
end;
$_$ language plpgsql security definer set search_path = '';

-- Helper: get transaction as JSON
create or replace function internal.get_transaction_json(p_tx_id uuid)
returns jsonb as $_$
  select jsonb_build_object(
    'id',t.id,'type',t.type,'scope',t.scope,'amount',t.amount,'paid_by',t.paid_by,'split_mode',t.split_mode,
    'splits',coalesce((select jsonb_agg(to_jsonb(s.*)) from public.transaction_splits s where s.transaction_id=t.id),'[]'::jsonb)
  ) from public.transactions t where t.id=p_tx_id;
$_$ language sql security definer set search_path = '' stable;

-- 6. RPC: update_project_expense =============================================

create or replace function internal.update_project_expense(
  p_tx_id uuid, p_amount numeric default null, p_category text default null,
  p_description text default null, p_paid_by uuid default null,
  p_split_mode text default null, p_splits jsonb default null,
  p_project_id uuid default null, p_transaction_date timestamptz default null
) returns jsonb as $_$
declare
  v_org_id uuid; v_tx record; v_row record; v_settled numeric;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  select id,organization_id,paid_by,amount into v_tx
  from public.transactions where id=p_tx_id and scope='project' and deleted_at is null;
  if v_tx.id is null then raise exception 'Transaction not found or not a project expense'; end if;
  v_org_id := v_tx.organization_id;

  if coalesce(internal.is_org_member(v_org_id),false) is not true then
    raise exception 'Not a member of this organization'; end if;
  if internal.is_org_viewer(v_org_id) is true then
    raise exception 'Viewers cannot edit transactions'; end if;

  if p_amount is not null then
    if p_amount <= 0 then raise exception 'Amount must be positive'; end if;
    update public.transactions set amount=p_amount where id=p_tx_id; end if;
  if p_category is not null then update public.transactions set category=p_category where id=p_tx_id; end if;
  if p_description is not null then update public.transactions set description=p_description where id=p_tx_id; end if;
  if p_project_id is not null then update public.transactions set project_id=p_project_id where id=p_tx_id; end if;
  if p_transaction_date is not null then update public.transactions set transaction_date=p_transaction_date where id=p_tx_id; end if;

  if p_paid_by is not null and p_paid_by <> v_tx.paid_by then
    if exists(select 1 from public.settlements where transaction_id=p_tx_id) then
      raise exception 'Cannot change payer on a transaction with settlement history'; end if;
    update public.transactions set paid_by=p_paid_by where id=p_tx_id; v_tx.paid_by := p_paid_by;
  end if;

  if p_splits is not null then
    drop table if exists _tmp_old;
    create temp table _tmp_old as select id,profile_id from public.transaction_splits where transaction_id=p_tx_id;

    for v_row in
      select o.profile_id,coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) as settled
      from _tmp_old o left join public.settlements st on st.split_id=o.id group by o.profile_id
    loop
      if v_row.settled > 0 and not exists(
        select 1 from jsonb_array_elements(p_splits) s where (s.value->>'profile_id')::uuid = v_row.profile_id
      ) then raise exception 'Cannot remove a participant with settlement history: %', v_row.settled; end if;
    end loop;

    for v_row in
      select (s.value->>'profile_id')::uuid as pid,(s.value->>'amount')::numeric as new_amt
      from jsonb_array_elements(p_splits) s
    loop
      select coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0)
      into v_settled from _tmp_old o join public.settlements st on st.split_id=o.id where o.profile_id=v_row.pid;
      if v_settled > 0 and (v_row.new_amt is null or v_row.new_amt < v_settled) then
        raise exception 'Cannot reduce a settled split below %. Reverse or adjust the settlement first.', v_settled; end if;
    end loop;

    perform internal.replace_transaction_splits(p_tx_id, p_splits);
    drop table if exists _tmp_old;
  end if;

  return internal.get_transaction_json(p_tx_id);
end;
$_$ language plpgsql security definer set search_path = '';

-- 7. RPC: settle_up ==========================================================

create or replace function internal.settle_up(
  p_org_id uuid, p_creditor_id uuid, p_split_ids uuid[], p_payer_id uuid default null
) returns jsonb as $_$
declare
  v_caller uuid := auth.uid(); v_sid uuid; v_out numeric; v_ids uuid[]:='{}'; v_sum numeric:=0; v_n integer:=0;
  v_payer uuid;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id),false) is not true then
    raise exception 'Not a member'; end if;
  if internal.is_org_viewer(p_org_id) is true then raise exception 'Viewers cannot record settlements'; end if;

  v_payer := coalesce(p_payer_id, v_caller);
  if v_payer <> v_caller then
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

-- 8. RPC: settle_all =========================================================

create or replace function internal.settle_all(p_org_id uuid) returns jsonb as $_$
declare
  v_caller uuid := auth.uid(); v_net numeric; v_simp record; v_split record;
  v_out numeric; v_alloc numeric; v_rem numeric; v_res jsonb[]:='{}'; v_ri integer:=0;
begin
  if v_caller is null then raise exception 'Not authenticated'; end if;
  if coalesce(internal.is_org_member(p_org_id),false) is not true then raise exception 'Not a member'; end if;
  if internal.is_org_viewer(p_org_id) is true then raise exception 'Viewers cannot settle'; end if;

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

-- 9. RPC: reverse_settlement =================================================

create or replace function internal.reverse_settlement(p_settlement_id uuid, p_note text default null)
returns jsonb as $_$
declare
  v_org_id uuid; v_rec public.settlements;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select t.organization_id into v_org_id from public.settlements s
  join public.transactions t on t.id=s.transaction_id where s.id=p_settlement_id;
  if v_org_id is null then raise exception 'Settlement not found'; end if;
  if coalesce(internal.is_org_member(v_org_id),false) is not true then raise exception 'Not a member'; end if;
  if internal.is_org_viewer(v_org_id) is true then raise exception 'Viewers cannot reverse settlements'; end if;
  update public.settlements set reversed_at=now(),reversed_by=auth.uid(),reversal_note=p_note
  where id=p_settlement_id and reversed_at is null returning * into v_rec;
  if v_rec.id is null then raise exception 'Settlement already reversed'; end if;
  return to_jsonb(v_rec);
end;
$_$ language plpgsql security definer set search_path = '';

-- 10. RPC: calculate_simplified_debt_graph ====================================

create or replace function internal.calculate_simplified_debt_graph(p_org_id uuid)
returns jsonb as $_$
declare
  v_rec record; v_json jsonb; v_cred jsonb; v_debt jsonb; v_res jsonb[]:='{}';
  v_ci integer; v_di integer; v_c jsonb; v_d jsonb; v_amt numeric; v_idx integer:=0;
  v_cnet numeric; v_dnet numeric;
begin
  if coalesce(internal.is_org_member(p_org_id),false) is not true then raise exception 'Not a member'; end if;

  with nets as (
    select m.user_id,
      coalesce(sum(case when t.paid_by=m.user_id and sp.profile_id<>m.user_id then sp.amount-coalesce(s.amt,0) else 0 end),0)
      - coalesce(sum(case when sp.profile_id=m.user_id and t.paid_by<>m.user_id then sp.amount-coalesce(s.amt,0) else 0 end),0) as net
    from public.organization_members m
    join public.transactions t on t.organization_id=m.organization_id
    join public.transaction_splits sp on sp.transaction_id=t.id
    left join lateral (select coalesce(sum(st.amount) filter(where st.status='confirmed' and st.reversed_at is null),0) as amt
      from public.settlements st where st.split_id=sp.id) s on true
    where m.organization_id=p_org_id and t.scope='project' and t.type='expense' and t.deleted_at is null
    group by m.user_id having
      coalesce(sum(case when t.paid_by=m.user_id and sp.profile_id<>m.user_id then sp.amount-coalesce(s.amt,0) else 0 end),0)
      - coalesce(sum(case when sp.profile_id=m.user_id and t.paid_by<>m.user_id then sp.amount-coalesce(s.amt,0) else 0 end),0) <> 0
  )
  select jsonb_agg(jsonb_build_object('id',user_id,'net',round(net,2)) order by net desc)
  into v_json from nets;
  if v_json is null then return '[]'::jsonb; end if;

  -- Separate creditors/debtors
  select jsonb_agg(e order by (e->>'net')::numeric desc) into v_cred from jsonb_array_elements(v_json) e where (e->>'net')::numeric > 0.01;
  select jsonb_agg(e order by (e->>'net')::numeric asc) into v_debt from jsonb_array_elements(v_json) e where (e->>'net')::numeric < -0.01;
  if v_cred is null or v_debt is null then return '[]'::jsonb; end if;

  -- Greedy match
  v_ci := 0; v_di := 0;
  while v_ci < jsonb_array_length(v_cred) and v_di < jsonb_array_length(v_debt) loop
    v_c := v_cred->v_ci; v_cnet := (v_c->>'net')::numeric;
    v_d := v_debt->v_di; v_dnet := (v_d->>'net')::numeric;
    v_amt := least(v_cnet, abs(v_dnet));
    if v_amt >= 0.01 then
      v_idx := v_idx+1; v_res[v_idx] := jsonb_build_object(
        'from_id', v_d->>'id', 'to_id', v_c->>'id', 'amount', round(v_amt,2)
      );
    end if;
    v_cnet := v_cnet - v_amt; v_dnet := v_dnet + v_amt;
    if v_cnet < 0.01 then v_ci := v_ci+1; end if;
    if v_dnet > -0.01 then v_di := v_di+1; end if;
  end loop;
  return coalesce(to_jsonb(v_res), '[]'::jsonb);
end;
$_$ language plpgsql security definer set search_path = '' stable;

-- 11. PUBLIC INVOKER WRAPPERS =================================================

create or replace function public.create_project_expense(
  p_org_id uuid,p_project_id uuid,p_amount numeric,p_category text,
  p_paid_by uuid,p_split_mode text,p_splits jsonb,
  p_currency text default 'INR',p_description text default null,
  p_payment_method text default 'card',p_transaction_date timestamptz default now()
) returns jsonb language sql security invoker set search_path = '' as $$
  select internal.create_project_expense(p_org_id,p_project_id,p_amount,p_category,p_paid_by,p_split_mode,p_splits,p_currency,p_description,p_payment_method,p_transaction_date);
$$;

create or replace function public.update_project_expense(
  p_tx_id uuid,p_amount numeric default null,p_category text default null,
  p_description text default null,p_paid_by uuid default null,
  p_split_mode text default null,p_splits jsonb default null,
  p_project_id uuid default null,p_transaction_date timestamptz default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select internal.update_project_expense(p_tx_id,p_amount,p_category,p_description,p_paid_by,p_split_mode,p_splits,p_project_id,p_transaction_date);
$$;

create or replace function public.settle_up(
  p_org_id uuid,p_creditor_id uuid,p_split_ids uuid[], p_payer_id uuid default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select internal.settle_up(p_org_id,p_creditor_id,p_split_ids,p_payer_id);
$$;

create or replace function public.settle_all(p_org_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select internal.settle_all(p_org_id);
$$;

create or replace function public.reverse_settlement(p_settlement_id uuid, p_note text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select internal.reverse_settlement(p_settlement_id,p_note);
$$;

create or replace function public.calculate_simplified_debt_graph(p_org_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select internal.calculate_simplified_debt_graph(p_org_id);
$$;

-- 12. PRIVILEGE GRANTS ========================================================

revoke all on function internal.create_project_expense(uuid,uuid,numeric,text,uuid,text,jsonb,text,text,text,timestamptz) from public,anon;
revoke all on function internal.update_project_expense(uuid,numeric,text,text,uuid,text,jsonb,uuid,timestamptz) from public,anon;
revoke all on function internal.settle_up(uuid,uuid,uuid[],uuid) from public,anon;
revoke all on function internal.settle_all(uuid) from public,anon;
revoke all on function internal.reverse_settlement(uuid,text) from public,anon;
revoke all on function internal.calculate_simplified_debt_graph(uuid) from public,anon;
revoke all on function internal.insert_validated_splits(uuid,numeric,text,jsonb,uuid) from public,anon;
revoke all on function internal.get_transaction_json(uuid) from public,anon;
revoke all on function internal.delete_organization(uuid) from public,anon;

revoke all on function public.create_project_expense(uuid,uuid,numeric,text,uuid,text,jsonb,text,text,text,timestamptz) from public,anon;
revoke all on function public.update_project_expense(uuid,numeric,text,text,uuid,text,jsonb,uuid,timestamptz) from public,anon;
revoke all on function public.settle_up(uuid,uuid,uuid[],uuid) from public,anon;
revoke all on function public.settle_all(uuid) from public,anon;
revoke all on function public.reverse_settlement(uuid,text) from public,anon;
revoke all on function public.calculate_simplified_debt_graph(uuid) from public,anon;
revoke all on function public.delete_organization(uuid) from public,anon;

grant execute on function internal.create_project_expense(uuid,uuid,numeric,text,uuid,text,jsonb,text,text,text,timestamptz) to authenticated;
grant execute on function internal.update_project_expense(uuid,numeric,text,text,uuid,text,jsonb,uuid,timestamptz) to authenticated;
grant execute on function internal.settle_up(uuid,uuid,uuid[],uuid) to authenticated;
grant execute on function internal.settle_all(uuid) to authenticated;
grant execute on function internal.reverse_settlement(uuid,text) to authenticated;
grant execute on function internal.calculate_simplified_debt_graph(uuid) to authenticated;
grant execute on function internal.insert_validated_splits(uuid,numeric,text,jsonb,uuid) to authenticated;
grant execute on function internal.get_transaction_json(uuid) to authenticated;
grant execute on function internal.delete_organization(uuid) to authenticated;

grant execute on function public.create_project_expense(uuid,uuid,numeric,text,uuid,text,jsonb,text,text,text,timestamptz) to authenticated;
grant execute on function public.update_project_expense(uuid,numeric,text,text,uuid,text,jsonb,uuid,timestamptz) to authenticated;
grant execute on function public.settle_up(uuid,uuid,uuid[],uuid) to authenticated;
grant execute on function public.settle_all(uuid) to authenticated;
grant execute on function public.reverse_settlement(uuid,text) to authenticated;
grant execute on function public.calculate_simplified_debt_graph(uuid) to authenticated;
grant execute on function public.delete_organization(uuid) to authenticated;
