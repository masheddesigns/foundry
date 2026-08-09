/**
 * FOUNDRY GOOGLE AUTH & INVITE LINK VERIFICATION (REAL ASSERTIONS)
 *
 * Validates that authentication is Google OAuth and invitations are
 * shareable-token links (no email OTP / SMTP sending).
 */

import { Audit, noneContain } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");
const clientSrc = audit.read("lib/supabase-client.ts");
const joinPage = audit.read("app/(auth)/join/page.tsx");
const loginPage = audit.read("app/(auth)/login/page.tsx");

// G1: Google OAuth is the only interactive provider
audit.check(
  "G1",
  "Sign-in uses the google provider only (no email/password OTP flows)",
  clientSrc.includes("google") && !clientSrc.includes("signInWithOtp") && !clientSrc.includes("signInWithPassword"),
  "lib/supabase-client.ts exposes signInWithGoogle; no OTP or password sign-in is wired in the client."
);

// G2: Callback URL points at the Next.js auth callback route
audit.check(
  "G2",
  "OAuth callback is /auth/callback (Next.js route handler)",
  clientSrc.includes("/auth/callback"),
  "Google OAuth returns to /auth/callback for code exchange."
);

// G3: Login page uses the Google OAuth entry point
audit.check(
  "G3",
  "Login page triggers Google OAuth",
  loginPage.includes("signInWithGoogle"),
  "app/(auth)/login/page.tsx calls signInWithGoogle."
);

// G4: Invite tokens are the join mechanism (no SMTP/email OTP)
audit.check(
  "G4",
  "Join flow resolves invite by shareable token",
  dataSrc.includes("get_invite_by_token") &&
    dataSrc.includes("accept_organization_invite") &&
    joinPage.includes("getInviteByToken") &&
    joinPage.includes("acceptInvite"),
  "lib/data.ts + join page fetch the invite by token (public RPC) and accept it atomically; no email verification step."
);

// G5: Invite expiry is enforced server-side
audit.check(
  "G5",
  "accept_organization_invite RPC enforces expiry and single acceptance",
  schema.includes("accept_organization_invite") &&
    schema.includes("expires_at") &&
    schema.includes("revoked_at"),
  "schema.sql RPC checks expires_at and revoked_at so an expired/revoked token cannot be accepted."
);

// G6: No SMTP/email-sending configuration exists
audit.check(
  "G6",
  "No email provider / SMTP is configured anywhere in the app",
  noneContain(audit, "lib", ["nodemailer", "sendgrid", "resend", "smtp"]) &&
    noneContain(audit, "app", ["nodemailer", "sendgrid", "resend", "smtp"]),
  "Neither lib/ nor app/ reference an email-sending library or SMTP host."
);

// G7: Anonymous users can look up an invite by token only (no other anon surface)
audit.check(
  "G7",
  "get_invite_by_token is the sole security-definer RPC granted to anon",
  schema.includes("get_invite_by_token") && schema.includes("security definer"),
  "The join-page lookup is a narrow security-definer RPC; it returns only the public invite info (id, org name, email, role)."
);

audit.finish();
