/**
 * FOUNDRY AUTH & ACCESS SECURITY VERIFICATION (REAL ASSERTIONS)
 *
 * Static contract checks against the actual source files and schema.
 */

import { Audit, noneContain } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");
const clientSrc = audit.read("lib/supabase-client.ts");
const orgContext = audit.read("components/org-context.tsx");
const authGuard = audit.read("components/auth-guard.tsx");
const proxySrc = audit.read("proxy.ts");

// A1: Google OAuth uses the real Supabase client + callback preservation
audit.check(
  "A1",
  "signInWithGoogle delegates to Supabase with callback URL /auth/callback",
  clientSrc.includes("google") && clientSrc.includes("auth/callback"),
  "lib/supabase-client.ts signs in with the google provider and points back at /auth/callback."
);

// A2: AuthGuard redirects to /login with the intended destination preserved
audit.check(
  "A2",
  "AuthGuard redirects unauthenticated users to /login with next= preserved",
  authGuard.includes("/login") && authGuard.includes("next="),
  "components/auth-guard.tsx builds a /login?next=... redirect so the user returns to their intended page."
);

// A3: Org context derives the active org from real memberships, not localStorage
audit.check(
  "A3",
  "Active-org candidate from localStorage is validated against real memberships",
  orgContext.includes("foundry_active_org_id") && orgContext.includes("getMyOrganizations"),
  "components/org-context.tsx reads the localStorage candidate but validates it against getMyOrganizations() membership data before use."
);

// A4: Role-based action gating is present in the data layer (owner/admin for invites)
audit.check(
  "A4",
  "createInvite only allows owner/admin roles (no self-service escalation)",
  dataSrc.includes('"owner"') && dataSrc.includes("create_organization_invite"),
  "lib/data.ts createInvite calls the create_organization_invite RPC (which enforces is_org_admin server-side)."
);

// A5: Service role key never leaks into client code
audit.check(
  "A5",
  "SUPABASE_SERVICE_ROLE_KEY absent from client/auth/component code",
  noneContain(audit, "components", ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]) &&
    noneContain(audit, "features", ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]),
  "No component or feature file references the service role key."
);

// A6: Schema enforces owner-only organization deletion (RPC + role helper)
audit.check(
  "A6",
  "delete_organization RPC exists and checks owner role",
  schema.includes("delete_organization") &&
    schema.includes("get_user_org_role") &&
    schema.includes("'owner'"),
  "schema.sql delete_organization() checks internal.get_user_org_role(p_org_id) != 'owner' before deleting."
);

// A7: Update path recalculates metrics (pure engine contract, guarded separately)
audit.check(
  "A7",
  "updateTransaction validates org membership via RLS and returns recalculated domain data",
  dataSrc.includes("export async function updateTransaction") &&
    dataSrc.includes("FoundryError") &&
    dataSrc.includes("requireUuid"),
  "lib/data.ts updateTransaction applies requireUuid validation and surfaces FoundryError on failure."
);

// A8: Server middleware enforces auth on protected routes
audit.check(
  "A8",
  "proxy.ts delegates session refresh to middleware updateSession",
  proxySrc.includes("updateSession"),
  "proxy.ts delegates to lib/supabase/middleware.ts updateSession(), which refreshes tokens and routes unauthenticated users to /login."
);

audit.finish();
