-- ============================================================================
-- FOUNDRY — 2026-08-10: Split settlement truth sync
--
-- transaction_splits.is_settled historically went stale: settlements were
-- recorded against a split but the boolean flag was never updated, so anyone
-- reading the flag saw a fully-settled split as unsettled. The app now derives
-- settlement state from the confirmed settlements table (single source of
-- truth); this migration backfills the flag to match reality and installs a
-- trigger so it can never drift again.
--
-- Semantics: a split is settled iff it is the payer's own share
-- (transaction_splits.profile_id = transactions.paid_by) or the sum of its
-- confirmed settlements is >= its amount.
--
-- Security: the function is SECURITY DEFINER so the recompute UPDATE bypasses
-- RLS (the caller is already authorized to write the settlement that fired the
-- trigger), and EXECUTE is revoked from anon/authenticated/public because
-- trigger invocation does not require EXECUTE privilege — the function is only
-- reachable through the trigger.
-- ============================================================================

create or replace function public.sync_split_settled_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_split uuid;
begin
  v_split := coalesce(new.split_id, old.split_id);

  update public.transaction_splits ts
  set is_settled = (
    ts.profile_id = t.paid_by
    or coalesce((
      select sum(st.amount) from public.settlements st
      where st.split_id = ts.id and st.status = 'confirmed'
    ), 0) >= ts.amount
  )
  from public.transactions t
  where ts.id = v_split
    and t.id = ts.transaction_id;

  return null;
end;
$$;

revoke all on function public.sync_split_settled_state() from public, anon, authenticated;

drop trigger if exists trg_sync_split_settled_state on public.settlements;
create trigger trg_sync_split_settled_state
  after insert or update or delete on public.settlements
  for each row execute function public.sync_split_settled_state();

-- Backfill: reconcile existing rows so is_settled reflects settlements truth.
update public.transaction_splits ts
set is_settled = (
  ts.profile_id = t.paid_by
  or coalesce((
    select sum(st.amount) from public.settlements st
    where st.split_id = ts.id and st.status = 'confirmed'
  ), 0) >= ts.amount
)
from public.transactions t
where t.id = ts.transaction_id;
