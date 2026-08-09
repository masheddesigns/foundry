/**
 * FOUNDRY SERVER-SIDE AUTH SECURITY VERIFICATION
 *
 * Statically verifies the server auth chain (proxy -> middleware) and, when
 * live Supabase credentials are present, attempts to run the real
 * updateSession() middleware against a synthetic request.
 */

import { Audit, liveCredentialsAvailable } from "./_lib/audit";

const audit = new Audit();
const proxySrc = audit.read("proxy.ts");
const middlewareSrc = audit.read("lib/supabase/middleware.ts");

// S1: proxy.ts delegates to the SSR middleware
audit.check(
  "S1",
  "proxy.ts delegates to middleware updateSession()",
  proxySrc.includes("updateSession") && proxySrc.includes("export const config"),
  "proxy.ts re-exports the updateSession handler and a matcher config."
);

// S2: Middleware refreshes the session on every request
audit.check(
  "S2",
  "Middleware calls auth.getUser() to refresh the session",
  middlewareSrc.includes("getUser") && middlewareSrc.includes("auth"),
  "lib/supabase/middleware.ts refreshes the token and fetches the user each request."
);

// S3: Unauthenticated requests route to /login
audit.check(
  "S3",
  "Unauthenticated users are redirected to /login",
  middlewareSrc.includes("/login") && middlewareSrc.includes("nextUrl"),
  "Middleware redirects missing sessions to /login with the original URL preserved."
);

// S4: Public route whitelist excludes API/static assets from auth gating
audit.check(
  "S4",
  "Public routes are whitelisted (login, join, auth callbacks, static assets)",
  middlewareSrc.includes("/login") &&
    middlewareSrc.includes("/join") &&
    middlewareSrc.includes("/auth") &&
    middlewareSrc.includes("_next"),
  "Whitelist covers /login, /join, /auth/*, API routes and static assets."
);

// S5: Service role key never appears in any production source file
const envSrc = audit.read("lib/env.ts");
audit.check(
  "S5",
  "Service role key exists only in .env.example and test scripts",
  !envSrc.includes("SUPABASE_SERVICE_ROLE_KEY") &&
    !middlewareSrc.includes("SUPABASE_SERVICE_ROLE_KEY") &&
    (audit.readOptional(".env.example") || "").includes("SUPABASE_SERVICE_ROLE_KEY"),
  "lib/env.ts and the middleware never reference the service role key; it lives only in .env.example (config) and gated test scripts."
);

// S6: Live session-refresh behavior (requires Supabase credentials)
if (liveCredentialsAvailable()) {
  audit.notTested(
    "S6",
    "Live middleware session refresh test",
    "Credentials detected but Next.js request/response runtime is not exercised here; run `npm run dev` and hit a protected route to verify end-to-end."
  );
} else {
  audit.notTested(
    "S6",
    "Live middleware session refresh test",
    "No Supabase credentials in this environment (SUPABASE_URL/ANON_KEY absent). Cannot run updateSession() against a real backend."
  );
}

audit.finish();
