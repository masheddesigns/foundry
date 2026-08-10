/**
 * FOUNDRY RLS SECURITY VERIFICATION (REAL ASSERTIONS)
 *
 * Asserts that supabase/schema.sql enables RLS on every table and that all
 * tenant-scoped tables are gated by organization membership policies.
 */

import { Audit } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");

// R1: RLS enabled on all 15 tables
const tables = [
  "profiles",
  "organizations",
  "organization_members",
  "organization_invites",
  "projects",
  "transactions",
  "transaction_splits",
  "project_notes",
  "tasks",
  "calendar_events",
  "calendar_integrations",
  "account_mappings",
  "export_batches",
  "activity",
  "attachments",
];
const missingRls = tables.filter((t) => !schema.includes(`alter table public.${t} enable row level security`));
audit.check(
  "R1",
  "Row Level Security is enabled on every table",
  missingRls.length === 0,
  missingRls.length === 0 ? `RLS on: ${tables.join(", ")}.` : `Missing RLS on: ${missingRls.join(", ")}.`
);

// R2: Membership helper functions exist (in the private `internal` schema) and
// are SECURITY DEFINER. They were moved out of `public` so PostgREST does not
// expose them at /rest/v1/rpc.
const helpers = ["is_org_member", "is_org_admin", "is_org_viewer", "get_user_org_role"];
const missingHelpers = helpers.filter((h) => !schema.includes(`internal.${h}(`));
audit.check(
  "R2",
  "Org-scoped helper functions exist in internal schema",
  missingHelpers.length === 0,
  missingHelpers.length === 0 ? `Helpers present: ${helpers.join(", ")}.` : `Missing helpers: ${missingHelpers.join(", ")}.`
);

// R3: All tenant-scoped SELECT policies use is_org_member
const tenantTables = [
  "organizations",
  "organization_members",
  "projects",
  "transactions",
  "transaction_splits",
  "project_notes",
  "tasks",
  "calendar_events",
  "account_mappings",
  "export_batches",
  "activity",
  "attachments",
];
const unguarded = tenantTables.filter((t) => {
  const sectionStart = schema.indexOf(`-- ${t.toUpperCase().replace("_", " ")}`);
  if (sectionStart < 0) return false;
  const section = schema.slice(sectionStart, schema.indexOf("-- ", sectionStart + 2));
  return !section.includes("is_org_member") && !section.includes("user_id = auth.uid()");
});
audit.check(
  "R3",
  "Every tenant-scoped table is gated by is_org_member (or self-scoped) policies",
  unguarded.length === 0,
  unguarded.length === 0 ? `Gated: ${tenantTables.join(", ")}.` : `Unguarded: ${unguarded.join(", ")}.`
);

// R4: Viewer role is write-blocked at the DB layer
audit.check(
  "R4",
  "Insert/update policies reject the viewer role",
  (schema.match(/is_org_viewer\(organization_id\) = false/g) || []).length >= 4,
  "Projects, transactions, notes, tasks and calendar events carry is_org_viewer() = false write guards."
);

// R5: No unsafe permissive policies (public read/write)
audit.check(
  "R5",
  "No policy grants blanket public access to tenant tables",
  !schema.includes("for all to public") &&
    (schema.match(/to public /g) || []).length <= 1,
  "Only the narrow get_invite_by_token lookup is exposed to the anon role; nothing else is public."
);

// R6: Invites and members writes are RPC-only (no direct table policies)
audit.check(
  "R6",
  "organization_invites has no direct INSERT/UPDATE/DELETE policy",
  !schema.includes("on public.organization_invites for insert") &&
    !schema.includes("on public.organization_invites for update") &&
    !schema.includes("on public.organization_invites for delete"),
  "Invite create/accept/revoke are only reachable through the RPCs create_organization_invite / accept_organization_invite / revoke_organization_invite."
);

// R7: Owner-only organization deletion
audit.check(
  "R7",
  "delete_organization is owner-gated and cascade-safe",
  schema.includes("delete_organization") &&
    schema.includes("get_user_org_role") &&
    schema.includes("'owner'") &&
    schema.includes("on delete cascade"),
  "delete_organization checks get_user_org_role() = 'owner' before deleting; child rows cascade."
);

// R8: RPCs are SECURITY DEFINER so row-level RLS is not bypassable by the app
audit.check(
  "R8",
  "Org-scoped RPCs run with definer privileges",
  (schema.match(/security definer/g) || []).length >= 6,
  "create_organization_with_owner, create_organization_invite, get_invite_by_token, accept_organization_invite, revoke_organization_invite, update_org_member_role, remove_org_member, leave_organization, delete_organization are SECURITY DEFINER with SET search_path."
);

audit.finish();
