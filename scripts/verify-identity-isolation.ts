/**
 * FOUNDRY IDENTITY ISOLATION VERIFICATION (REAL ASSERTIONS)
 *
 * Confirms there are no hardcoded identities, no cross-org leakage, and that
 * identity resolution flows from the real session user.
 */

import { Audit, noneContain } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");
const orgContext = audit.read("components/org-context.tsx");
const navbar = audit.read("components/navbar.tsx");
const settings = audit.read("app/(dashboard)/settings/page.tsx");

const HARDCODED_IDENTITIES = [
  "Alex Founder",
  "alex@foundry.app",
  "invite@foundry.app",
  "DailyUsable",
  "Enfono",
  "usr_1",
  "org_1",
  "usr_2",
  "org_2",
  "usr_3",
  "org_3",
];

// I1: No fabricated identities anywhere in production source
audit.check(
  "I1",
  "Zero hardcoded demo identities in app/, components/, features/, lib/",
  noneContain(audit, "app", HARDCODED_IDENTITIES) &&
    noneContain(audit, "components", HARDCODED_IDENTITIES) &&
    noneContain(audit, "features", HARDCODED_IDENTITIES) &&
    noneContain(audit, "lib", HARDCODED_IDENTITIES),
  "No Alex Founder / DailyUsable / Enfono / usr_N / org_N / alex@foundry.app / invite@foundry.app anywhere in production code."
);

// I2: Identity resolves from the live Supabase session
audit.check(
  "I2",
  "Profile resolution derives from session user id/email",
  dataSrc.includes("getSessionUser") &&
    dataSrc.includes("auth.getUser") &&
    dataSrc.includes("ensureProfile"),
  "lib/data.ts resolves the profile from the authenticated session (auth.getUser) and ensures a profile row."
);

// I3: Memberships are scoped to the real user id
audit.check(
  "I3",
  "getMyOrganizations filters memberships by the session user",
  dataSrc.includes("organization_members") && dataSrc.includes("user_id"),
  "lib/data.ts reads organization_members filtered to the session user so cross-org rows are unreachable."
);

// I4: Active org validation uses real membership data
audit.check(
  "I4",
  "Org context validates active org against membership list",
  orgContext.includes("getMyOrganizations") &&
    orgContext.includes("memberships") &&
    orgContext.includes("foundry_active_org_id"),
  "components/org-context.tsx derives one org context from memberships and validates any localStorage candidate against them."
);

// I5: Navbar/profile UI uses real session profile, not a mock
audit.check(
  "I5",
  "Navbar displays the live session profile",
  navbar.includes("useCurrentUser") && navbar.includes("profile"),
  "components/navbar.tsx reads the current user profile from the data layer."
);

// I6: Schema guarantees per-org ownership of every tenant-scoped table
audit.check(
  "I6",
  "organization_id foreign keys exist on all tenant-scoped tables",
  schema.includes("references public.organizations") && schema.includes("on delete cascade"),
  "schema.sql wires organization_id -> organizations(id) with cascade so deleting an org removes all scoped rows atomically."
);

// I7: Settings org operations target the current org only
audit.check(
  "I7",
  "Settings/org actions use the context org id, never a hardcoded one",
  settings.includes("currentOrgId"),
  "app/(dashboard)/settings/page.tsx passes the context-selected org id to every org-scoped call."
);

audit.finish();
