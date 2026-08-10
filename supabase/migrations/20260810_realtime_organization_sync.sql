-- ============================================================================
-- FOUNDRY — 2026-08-10: Realtime cross-account org sync
--
-- Adds the org-scoped tables to the `supabase_realtime` publication so the
-- browser client can subscribe to postgres_changes and auto-refresh the active
-- org's query slices (React Query) when another account changes shared data.
--
-- Security model is UNCHANGED: Supabase Realtime Authorization still applies
-- RLS SELECT policies as the subscribing role (authenticated) on delivery, so
-- a subscriber can only ever receive events for rows it is allowed to read.
-- We only publish the org tables we actually subscribe to.
--
-- transaction_splits is intentionally NOT published: it has no
-- organization_id column, is 1:1 derived from transactions, and is never
-- mutated independently (splits change only when their transaction changes),
-- so transaction events already cover split changes.
--
-- Idempotent: each table is added only if it is not already in the
-- publication, so re-running is a no-op.
-- ============================================================================

do $$
declare
  t text;
  pub_tables text[] := array[
    'organizations',
    'organization_members',
    'organization_invites',
    'projects',
    'transactions',
    'project_notes',
    'tasks',
    'calendar_events',
    'account_mappings',
    'categories',
    'export_batches',
    'activity',
    'settlements'
  ];
begin
  foreach t in array pub_tables
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
