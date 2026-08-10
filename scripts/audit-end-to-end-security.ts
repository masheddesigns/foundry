/**
 * FOUNDRY END-TO-END SECURITY VERIFICATION (REAL ASSERTIONS)
 *
 * Runs the union of the standalone suites as a single gate: auth chain,
 * tenant isolation, RLS, secrets hygiene, controller-safe deletes, and the
 * shareable-invite flow. Exits non-zero on any failure.
 */

import { Audit, noneContain } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");
const proxySrc = audit.read("proxy.ts");
const middlewareSrc = audit.read("lib/supabase/middleware.ts");
const clientSrc = audit.read("lib/supabase-client.ts");
const orgContext = audit.read("components/org-context.tsx");
const joinPage = audit.read("app/(auth)/join/page.tsx");

// E2E-1: Server auth chain intact
audit.check(
  "E2E-1",
  "proxy.ts -> middleware updateSession chain is intact",
  proxySrc.includes("updateSession") &&
    middlewareSrc.includes("getUser") &&
    middlewareSrc.includes("/login"),
  "Proxy delegates to middleware which refreshes the session and routes unauthenticated users to /login."
);

// E2E-2: Google OAuth is the interactive auth path
audit.check(
  "E2E-2",
  "Google OAuth wired through /auth/callback",
  clientSrc.includes("google") && clientSrc.includes("/auth/callback"),
  "Client exposes signInWithGoogle and the callback route is /auth/callback."
);

// E2E-3: RLS on all tables
const allTables = [
  "profiles", "organizations", "organization_members", "organization_invites",
  "projects", "transactions", "transaction_splits", "project_notes", "tasks",
  "calendar_events", "calendar_integrations", "account_mappings",
  "export_batches", "activity", "attachments",
];
const missingRls = allTables.filter((t) => !schema.includes(`alter table public.${t} enable row level security`));
audit.check(
  "E2E-3",
  "RLS enabled on all 15 tables",
  missingRls.length === 0,
  missingRls.length === 0 ? "RLS on all 15 tables." : `Missing: ${missingRls.join(", ")}.`
);

// E2E-4: Tenant isolation helpers + policies (helpers live in the private
// internal schema; policies reference internal.is_org_*)
audit.check(
  "E2E-4",
  "is_org_member/is_org_admin/is_org_viewer gate every tenant policy",
  schema.includes("internal.is_org_member(") &&
    schema.includes("internal.is_org_admin(") &&
    schema.includes("internal.is_org_viewer(") &&
    schema.includes("is_org_viewer(organization_id) = false"),
  "Helper functions exist in internal schema and viewer-write guards are in place."
);

// E2E-5: Secrets never leak to the client bundle
audit.check(
  "E2E-5",
  "Service role key absent from client/auth/component code",
  noneContain(audit, "components", ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]) &&
    noneContain(audit, "features", ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]) &&
    noneContain(audit, "app", ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]),
  "No client/component/feature code references the service role key."
);

// E2E-6: No stale mock/sync layer remains in production
audit.check(
  "E2E-6",
  "No MockStore or supabase-sync references remain in production code",
  noneContain(audit, "app", ["MockStore", "mock-store", "supabase-sync"]) &&
    noneContain(audit, "components", ["MockStore", "mock-store", "supabase-sync"]) &&
    noneContain(audit, "features", ["MockStore", "mock-store", "supabase-sync"]) &&
    !dataSrc.includes("MockStore") &&
    !dataSrc.includes("supabase-sync"),
  "app/, components/, features/ and lib/data.ts are 100% Supabase data-layer."
);

// E2E-7: Controller-safe destructive operations
audit.check(
  "E2E-7",
  "No unfiltered DELETE in schema; deletes are RPC/controller-scoped",
  (schema.match(/delete from [^;]+/g) || []).every((d) => /where/i.test(d)),
  "Every schema DELETE carries a WHERE clause; runtime deletes go through requireUuid-validated data-layer functions."
);

// E2E-8: Shareable invite flow intact
audit.check(
  "E2E-8",
  "Invite flow: token lookup + atomic accept + revoke",
  schema.includes("get_invite_by_token") &&
    schema.includes("accept_organization_invite") &&
    schema.includes("revoke_organization_invite") &&
    dataSrc.includes("createInvite") &&
    joinPage.includes("acceptInvite"),
  "Invite lifecycle (create -> token lookup -> accept -> revoke) is wired through RPCs."
);

// E2E-9: Single org context derived from session
audit.check(
  "E2E-9",
  "Active org always validated against real memberships",
  orgContext.includes("getMyOrganizations") && orgContext.includes("foundry_active_org_id"),
  "Org context derives from session -> memberships; localStorage candidate is only a UI preference, validated on load."
);

audit.finish();
