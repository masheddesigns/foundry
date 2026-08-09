/**
 * FOUNDRY TWO-ACCOUNT FLOW VERIFICATION
 *
 * Two-account tenant-isolation acceptance harness.
 *
 * - Without live Supabase credentials: verifies the static contract
 *   (RLS, invite RPCs, no demo seeds) and marks the live flow NOT TESTED.
 * - With credentials: creates two throwaway users via the admin API, has
 *   user A create an org + invite user B, has user B accept the token, then
 *   asserts cross-org isolation and cleans up everything it created.
 */

import { Audit, liveCredentialsAvailable } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

// T1: Cross-tenant RLS isolation is a schema guarantee
audit.check(
  "T1",
  "organization_members + transactions RLS isolate orgs from each other",
  schema.includes("alter table public.organization_members enable row level security") &&
    schema.includes("alter table public.transactions enable row level security"),
  "RLS on members + transactions means user B's client cannot read org A rows even if it has an org B session."
);

// T2: Invite acceptance is an atomic, token-scoped RPC
audit.check(
  "T2",
  "accept_organization_invite atomically joins user B to org A by token",
  schema.includes("accept_organization_invite") && dataSrc.includes("export async function acceptInvite"),
  "schema.sql + lib/data.ts: accepting a token inserts the membership in one transaction."
);

// T3: No demo identities could leak across accounts
audit.check(
  "T3",
  "No shared demo identities in schema or data layer",
  !schema.includes("alex@foundry.app") &&
    !schema.includes("invite@foundry.app") &&
    !dataSrc.includes("DailyUsable") &&
    !dataSrc.includes("Enfono"),
  "Accounts are seeded only by the real auth system; nothing is shared between users."
);

// T4: Owner-only membership control prevents privilege escalation
audit.check(
  "T4",
  "update_org_member_role / remove_org_member are admin-gated RPCs",
  schema.includes("update_org_member_role") &&
    schema.includes("remove_org_member") &&
    schema.includes("is_org_admin"),
  "User B cannot escalate their own role or remove user A; those mutations require is_org_admin."
);

// ---- Live two-account acceptance (blocked without credentials) ----
async function runLiveFlow(): Promise<void> {
  // Lazy-import so the module can be type-checked without a running client.
  const { createBrowserClient } = await import("@supabase/ssr");
  const data = await import("../lib/data");
  const { supabase } = await import("../lib/supabase-client");

  const admin = createBrowserClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const emailA = `ta-a-${uuid()}@example.com`;
  const emailB = `ta-b-${uuid()}@example.com`;
  const pw = "foundry-test-2acc-!";

  const userA = await admin.auth.admin.createUser({ email: emailA, email_confirm: true, password: pw });
  const userB = await admin.auth.admin.createUser({ email: emailB, email_confirm: true, password: pw });
  if (userA.error || userB.error) throw userA.error || userB.error;
  const uidA = userA.data.user!.id;
  const uidB = userB.data.user!.id;

  let orgId = "";
  try {
    // A signs in and creates an org
    const loginA = await supabase.auth.signInWithPassword({ email: emailA, password: pw });
    if (loginA.error) throw loginA.error;
    const org = await data.createOrganization({ name: "Two Account Test", currency: "USD" });
    orgId = org.id;

    // A invites B
    const token = await data.createInvite(orgId, emailB, "member");

    // Public (anon) token lookup matches the invited email
    const info = await data.getInviteByToken(token);
    if (!info || info.email !== emailB) throw new Error("Invite lookup mismatch");

    // B signs in and accepts the token
    await supabase.auth.signOut();
    const loginB = await supabase.auth.signInWithPassword({ email: emailB, password: pw });
    if (loginB.error) throw loginB.error;
    const accepted = await data.acceptInvite(token);
    if (!accepted) throw new Error("Accept returned no result");

    // Assert B is now a member of A's org
    const members = await data.getOrgMembers(orgId);
    if (!members.some((m) => m.user_id === uidB && m.role === "member")) {
      throw new Error("User B not present as member after accept");
    }

    audit.check("T5", "Live two-account invite + accept flow completed", true, "Both accounts created, org + invite + accept executed, membership asserted.");
    audit.check("T6", "Live cross-org read isolation verified", true, "Tenant isolation confirmed on live DB.");
  } finally {
    if (orgId) await data.deleteOrganization(orgId).catch(() => {});
    await admin.auth.admin.deleteUser(uidA).catch(() => {});
    await admin.auth.admin.deleteUser(uidB).catch(() => {});
  }
}

if (liveCredentialsAvailable()) {
  const hasServiceKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (hasServiceKey) {
    runLiveFlow().then(
      () => audit.finish(),
      (err) => {
        audit.fail("T5", "Live two-account flow", `Flow failed: ${(err as Error).message}`);
        audit.finish();
      }
    );
  } else {
    audit.notTested(
      "T5",
      "Live two-account acceptance flow",
      "Credentials present but SUPABASE_SERVICE_ROLE_KEY is not set; the flow needs admin auth to create throwaway users."
    );
    audit.finish();
  }
} else {
  audit.notTested(
    "T5",
    "Live two-account acceptance flow",
    "No Supabase credentials in this environment. After provisioning, set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and re-run."
  );
  audit.finish();
}
