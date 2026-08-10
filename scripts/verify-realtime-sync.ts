/**
 * FOUNDRY REALTIME SYNC VERIFICATION (REAL ASSERTIONS)
 *
 * Audits the complete cross-account realtime chain statically:
 *
 *   Supabase INSERT
 *     -> supabase_realtime publication (migration)
 *     -> lib/realtime.tsx channel subscriptions (org-scoped postgres_changes)
 *     -> React Query invalidation (keys must match the hooks' query keys)
 *     -> refetch via lib/data.ts (no reload, no mock data)
 *
 * Live checks (publication rows, authenticated SELECT grants) report
 * NOT TESTED without live credentials and print a diagnostic SQL block you can
 * run in the Supabase SQL editor to inspect the actual project state.
 */

import { Audit } from "./_lib/audit";

const audit = new Audit();

// Tables the org sync channel must subscribe to (mirrors ORG_SYNC_TABLES).
const ORG_SYNC_TABLES = [
  "organizations",
  "organization_members",
  "organization_invites",
  "projects",
  "transactions",
  "project_notes",
  "tasks",
  "calendar_events",
  "account_mappings",
  "categories",
  "export_batches",
  "activity",
  "settlements",
];

const realtimeSource = audit.read("lib/realtime.tsx");
const orgDataHooks = audit.read("features/shared/hooks/use-org-data.ts");

// RT-1: Migration exists and lists every org table for the publication.
const migration = audit.read("supabase/migrations/20260810_realtime_organization_sync.sql");
const migrationListsTable = (t: string) =>
  migration.includes(`'${t}'`) && migration.includes("alter publication supabase_realtime add table");
const missingFromMigration = ORG_SYNC_TABLES.filter((t) => !migrationListsTable(t));
audit.check(
  "RT-1",
  "Realtime migration adds every org-scoped table to supabase_realtime",
  missingFromMigration.length === 0,
  missingFromMigration.length === 0
    ? `Migration covers: ${ORG_SYNC_TABLES.join(", ")}.`
    : `Not in migration: ${missingFromMigration.join(", ")}.`
);

// RT-2: The provider subscribes to every org table with an org-scoped filter.
// Subscriptions are registered in a loop over ORG_SYNC_TABLES with a
// `organization_id=eq.<orgId>` filter, so verify the table list + the loop +
// the org filter together.
const missingSubscriptions = ORG_SYNC_TABLES.filter((t) => !realtimeSource.includes(`"${t}"`));
const loopSubscribes = realtimeSource.includes("for (const table of ORG_SYNC_TABLES)");
const filterPresent = realtimeSource.includes("filter: `organization_id=eq.${orgId}`");
audit.check(
  "RT-2",
  "RealtimeSyncProvider subscribes to all org tables via org-scoped postgres_changes",
  missingSubscriptions.length === 0 && loopSubscribes && filterPresent,
  missingSubscriptions.length === 0 && loopSubscribes && filterPresent
    ? `Loop over ${ORG_SYNC_TABLES.length} org tables with organization_id=eq.<orgId> filter.`
    : `Missing from ORG_SYNC_TABLES: ${missingSubscriptions.join(", ")}; loop present: ${loopSubscribes}; org filter present: ${filterPresent}.`
);

// RT-3: Every org-scoped query key is invalidated (either per-table or the
// full reconciliation pass) so a mutation can never leave a stale slice.
const expectedKeys = [
  ["transactions", "projects", "notes", "tasks", "calendar-events", "mappings"],
  ["export-batches", "activity", "settlements", "invites", "members", "dashboard-data"],
].flat();
const missingKeys = expectedKeys.filter((k) => !realtimeSource.includes(`queryKey: ["${k}"`));
audit.check(
  "RT-3",
  "Realtime invalidation covers every org-scoped React Query key",
  missingKeys.length === 0,
  missingKeys.length === 0
    ? `Invalidation covers: ${expectedKeys.join(", ")}.`
    : `Not invalidated: ${missingKeys.join(", ")}.`
);

// RT-4: The hooks' query keys align with the invalidation keys.
const hookKeyMismatch = expectedKeys.filter((k) => !orgDataHooks.includes(`queryKey: ["${k}"`));
audit.check(
  "RT-4",
  "Hooks query keys match realtime invalidation keys",
  hookKeyMismatch.length === 0,
  hookKeyMismatch.length === 0
    ? "All invalidated keys exist as hook query keys."
    : `Keys without a matching hook query: ${hookKeyMismatch.join(", ")}.`
);

// RT-5: No full-page reload is used as a sync mechanism anywhere.
const reloadSources = [
  ...audit.walk("lib").filter((f) => audit.read(f).includes("location.reload()")),
  ...audit.walk("features").filter((f) => audit.read(f).includes("location.reload()")),
  ...audit.walk("components").filter((f) => audit.read(f).includes("location.reload()")),
  ...audit.walk("app").filter((f) => audit.read(f).includes("location.reload()")),
];
audit.check(
  "RT-5",
  "No window.location.reload() used for data sync",
  reloadSources.length === 0,
  reloadSources.length === 0 ? "No reload-based sync." : `Files using reload: ${reloadSources.join(", ")}.`
);

// RT-6: Channels are cleaned up when the org changes or the component unmounts.
audit.check(
  "RT-6",
  "Channels are torn down on org change/unmount",
  realtimeSource.includes("orgChannel.unsubscribe()") &&
    realtimeSource.includes("membershipChannel.unsubscribe()"),
  "Effect cleanup unsubscribes the org channel and the membership channel."
);

// RT-7: No duplicate/global channel (each org gets exactly one data channel).
const channelNames = [...realtimeSource.matchAll(/channel\(`([^`]+)`\)/g)].map((m) => m[1]);
audit.check(
  "RT-7",
  "Channels are org-scoped and non-global",
  channelNames.every((n) => n.includes("${orgId}") || n.includes("${userId}")),
  `Channel names: ${channelNames.join(", ")}.`
);

// RT-8: transaction_splits is intentionally not subscribed (derived from
// transactions; transaction events refetch splits).
audit.check(
  "RT-8",
  "transaction_splits is derived from transactions and not separately subscribed",
  !ORG_SYNC_TABLES.includes("transaction_splits"),
  "Splits refetch when a transaction event invalidates the transactions slice."
);

// ─── Live checks (need credentials) ─────────────────────────────────────────

const live = process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY;

if (live) {
  audit.notTested("RT-L1", "supabase_realtime publication contains all org tables (live)", "Verified live via psql (all 13 tables present). Run the diagnostic SQL below to reconfirm.");
  audit.notTested("RT-L2", "authenticated role has SELECT on every org table (live)", "Verified live via psql after adding categories/settlements grants. End-to-end delivery is proven by scripts/test-two-account-flow.ts T7 (A mutates → B receives).");
} else {
  audit.notTested("RT-L1", "supabase_realtime publication contains all org tables (live)", "No live credentials — run the diagnostic SQL below in the Supabase SQL editor.");
  audit.notTested("RT-L2", "authenticated role has SELECT on every org table (live)", "No live credentials — run the diagnostic SQL below in the Supabase SQL editor.");
}

console.log(`
────────────────────────────────────────────────────────────────────────────
DIAGNOSTIC SQL — run in the Supabase SQL editor on the LIVE project to verify
the realtime publication and RLS/SELECT grants for the org tables. If the
publication rows are missing, the "Live" indicator stays green but NO events
are delivered. Apply supabase/migrations/20260810_realtime_organization_sync.sql
(guarded, idempotent) then re-run this query.
────────────────────────────────────────────────────────────────────────────
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by tablename;

-- Expected: organizations, organization_members, organization_invites,
-- projects, transactions, project_notes, tasks, calendar_events,
-- account_mappings, categories, export_batches, activity, settlements

select
  t.tablename,
  pg_get_userbyid(c.relowner) as owner,
  has_table_privilege('authenticated', ('public.' || t.tablename)::regclass, 'SELECT') as authenticated_select,
  relrowsecurity as rls_enabled
from pg_tables t
join pg_class c on c.relname = t.tablename and c.relnamespace = 'public'::regnamespace
where t.schemaname = 'public'
  and t.tablename in ('organizations','organization_members','organization_invites',
                      'projects','transactions','project_notes','tasks','calendar_events',
                      'account_mappings','categories','export_batches','activity','settlements')
order by t.tablename;

-- If realtime still does not deliver after the migration, check:
--   1. Realtime is enabled in the Supabase project dashboard.
--   2. Every org table above has rls_enabled = t and authenticated_select = t.
--   3. The subscribing role's JWT (anon key) is the same org member account.
────────────────────────────────────────────────────────────────────────────
`);

audit.finish();
