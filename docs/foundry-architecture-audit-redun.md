# FOUNDRY PRODUCTION ARCHITECTURE AUDIT — REDUNDANT VERIFICATION

**Scope:** Read-only audit of the Foundry repo at `~/Documents/Daily Usable X` (deploy: `https://foundersneverlies.vercel.app`, Supabase: `https://lrdgbkdxnyaobhwdcabn.supabase.co`).

**Method:** Source reads, grep inventory, Next 16 bundled-docs verification (`node_modules/next/dist/docs/`), production bundle fetch (real anon key + `openapi.json` 403 captured by prior session), local `npm run build`. **No code changes, no schema/DB changes, no live DB access** (no service-role key, no DB password, no Supabase CLI in this environment).

**Status legend:** PASS / FAIL / WARNING / NOT TESTED / BLOCKED.

---

## 1. EXECUTIVE VERDICT

| # | Question (reconstructed from audit scope) | Answer |
|---|------|-------|
| Q1 | Is a mock/local store present in the production data path? | **YES** |
| Q2 | Do production pages/hooks read directly from Supabase? | **NO** — all read `MockStore`/localStorage |
| Q3 | Is profile identity derived strictly from authenticated Supabase user + persisted? | **NO** — insert blocked by RLS; profile lives in localStorage only |
| Q4 | Are org IDs real server-generated UUIDs? | **NO** — `org_<timestamp>` locally; hash-fabricated UUIDs (`ensureUuid`) pushed to server |
| Q5 | Is there a duplicate-org / duplicate-membership risk? | **YES** — dual-row upsert in `pushOrgCreationToSupabase` / `pushMemberJoinToSupabase` |
| Q6 | Can account switching produce stale or cross-account org state? | **YES** |
| Q7 | Is the invite flow bound to the recipient email? | **NO** — no email check in `join/page.tsx` or `accept_organization_invite` RPC; docs claim it does |
| Q8 | Is `supabase/schema.sql` internally consistent and applicable? | **NO** — `uuid`↔`text` FK type mismatches abort application; prod DB state unknowable |
| Q9 | Does RLS protect data as the docs claim? | **BLOCKED** (no DB access). Schema-as-written has at least one hole (no INSERT policy on `profiles`) |
| Q10 | Is the PWA service-worker caching safe? | **PASS** |
| Q11 | Are secrets safe in the repo? | **PASS with WARNING** (placeholder anon key in source; real anon key deployed is expected) |
| Q12 | Do the shipped `verify-*` scripts prove production behavior? | **NO** — hardcoded PASS; they test `MockStore` only |
| Q13 | Does the project compile (build/typecheck)? | **PASS** — `npm run build` OK (compilation ≠ runtime correctness) |
| Q14 | Is the app ready for multi-account private beta? | **NO** |

**Final score: 2/14 PASS (Q10, Q13). 1 WARNING-tagged PASS (Q11). 2 BLOCKED/NOT TESTED (Q9, plus live multi-account). 9 FAIL/WARNING-grounded NO answers.**

---

## 2. ROOT-CAUSE CHAIN FOR MULTI-ACCOUNT ORG/MEMBERSHIP INCONSISTENCY

The reported symptom (Account A and Account B see different orgs/members) is fully explained by the code:

1. **Local-first write.** `MockStore.addOrganization` (`lib/mock-store.ts:206`) creates the org with `id: "org_${Date.now()}"` and writes it to `localStorage` (key `foundry_organizations`) *before* any remote call. `localStorage` is the UI's source of truth everywhere.
2. **Remote write creates duplicates.** `pushOrgCreationToSupabase` (`lib/supabase-sync.ts:130-224`) upserts **two** org rows: `{id: "org_..."}` and `{id: ensureUuid("org_...")}` (hash-fabricated UUID). Same dual-row pattern for profiles and `organization_members`.
3. **Invites point at one of the two.** `createInviteInSupabase` (`supabase-sync.ts:247-254`) inserts `organization_id: ensureUuid(orgId)` — only the fabricated-UUID org row, not the `org_...` row.
4. **Joining reassigns ownership.** `pushMemberJoinToSupabase` (`supabase-sync.ts:71-93`) upserts the org with `created_by: userId` = the *joining* user. Under strict RLS this update is denied (silently, via empty `try/catch`); without RLS it overwrites the founder's `created_by` — ownership corruption.
5. **Reads diverge per account.** `fetchUserOrgsFromSupabase` (`supabase-sync.ts:632`) unions orgs where the user is `organization_members.user_id` OR `organizations.created_by`. Account A is owner of **both** duplicate rows → sees the org twice. Account B (invited) is member of only the UUID row → sees one. Switcher and `AuthGuard` therefore show different org lists per account.
6. **Silent write failure.** `resolveUserProfile` (`lib/supabase-client.ts:59-75`) inserts into `profiles`, which has **no INSERT RLS policy** → insert fails → the catch returns an in-memory profile. Because `organizations.created_by` FK-references `profiles(id)`, org/member inserts then fail FK too. Every remote write is wrapped in `try/catch { console.error }` (many with empty `catch {}`), so **the app is indistinguishable from "working" while the DB is empty or half-populated**.
7. **Logout nukes local truth.** `MockStore.signOut()` (`lib/mock-store.ts:872-887`) deletes every `foundry_*` localStorage key. After switching accounts the second account starts with zero cached orgs and depends entirely on the broken remote fetch → "my org disappeared" / "I see nothing".
8. **Eviction only half-works.** `AuthGuard` (`components/auth-guard.tsx:63-65`) evicts local orgs only `if (remoteOrgs.length > 0)`. When the remote fetch returns `[]` (silent DB failure), stale orgs from a prior account in the same browser are **not** evicted → possible cross-account leakage on a shared browser.
9. **ID format mismatch between RPC and client.** `accept_organization_invite` (schema.sql:487) computes `member_id := md5(...)::uuid`; the client uses a different deterministic hash (`ensureUuid`). Local member rows and DB member rows get different IDs → duplicated member entries after merge.

---

## 3. PHASE-BY-PHASE FINDINGS

### Phase 1 — Repo/config inventory
**STATUS: PASS**
Verified repo layout, `package.json`, `next.config.ts`, `proxy.ts`, `.env.example`, `AGENTS.md`. Next.js 16.3.0 (Turbopack); middleware is `proxy.ts` (project root) per bundled docs.

### Phase 2 — Mock/demo/local-first removal proof
**STATUS: FAIL**
`MockStore` is imported by **19 production files** (all pages under `app/(dashboard)`, both auth pages, `AuthGuard`, `Navbar`, `OrgSwitcher`, `QuickAddSheet`, all feature hooks, task/note/event drawers, zoho-export modal) plus `lib/supabase-client.ts` and `lib/supabase-sync.ts`, plus 8 scripts. Full list captured during audit. Removing it without a Supabase-first replacement breaks the app.
Classification: production data source of truth (not a test helper, not a fallback) — the exact thing the prompt's Phase 2 wants removed.

### Phase 3 — Auth/profile lifecycle
**STATUS: FAIL**
- `resolveUserProfile` insert fails under RLS (no INSERT policy on `profiles`) → profile persisted only to `localStorage` (`foundry_current_user_profile`) via `MockStore.setCurrentProfile` (`auth-guard.tsx:44`).
- `auth-guard.tsx:51` auto-accepts invites by email (`autoAcceptPendingInvitesForEmail`) — accepts **every** pending invite for that email without the user's explicit action.
- `auth-guard.tsx:86` re-calls `pushOrgCreationToSupabase` on **every route change**, re-triggering duplicate upserts.
- Callback (`app/auth/callback/route.ts`) exchanges code + `safeNext` redirect; no profile-creation/onboarding enforcement server-side.

### Phase 4/18 — Session & client divergence
**STATUS: WARNING**
`lib/supabase-client.ts:10-23` instantiates a **browser** client on the server with an in-memory `dummyCookies` map. Currently only reached from client components, so latent — but any server-side import would get an unauthenticated cookie-less client. Server path (`proxy.ts` → `lib/supabase/middleware.ts` → `createServerClient`) is separate and correct. Same hardcoded placeholder anon-key fallback in all three clients.

### Phase 5/6/13 — Org membership / invitation root cause
**STATUS: FAIL** (see Root-Cause Chain, points 2–6)
- Duplicate org rows, ownership re-assignment on join, silent write failures.
- **Invite email check does not exist.** `join/page.tsx` (full read) never compares `invite.email` with `currentUser.email`. The `accept_organization_invite` RPC (schema.sql:459-505) also ignores email. Docs (`docs/final-production-readiness-audit.md:23`, `docs/end-to-end-security-audit-report.md:16`, `docs/phase9-production-smoke-test-report.md:27`) claim `JoinContent` enforces `invite.email === session.email` — **documented claim contradicts code**.
- `createInviteInSupabase` returns a token even when the DB insert failed (no error check, `supabase-sync.ts:252-263`); the settings page then stores a locally generated invite and displays a share link that can never resolve (`settings/page.tsx:161-182`).
- `handleGenerateInvite` fallback token `INV_${Date.now()}_${Math.random()...}` (`settings/page.tsx:162`) — non-crypto token, never persisted.

### Phase 7/8 — Schema & RLS
**STATUS: FAIL / BLOCKED for live RLS**
`schema.sql`:
- `profiles.id`, `organizations.id`, `organization_members.id/org/user`, `organization_invites`, `projects`, `transactions` are `text` (lines 8, 19, 32-34, 44-50, 60-64, 73-90).
- Tables 7–15 (`transaction_splits`, `project_notes`, `tasks`, `calendar_events`, `calendar_integrations`, `account_mappings`, `export_batches`, `activity`, `attachments`) declare `uuid` columns **referencing those `text` PKs** (e.g. `transaction_splits.transaction_id uuid references public.transactions(id)` at line 95; `project_notes.organization_id uuid references public.organizations(id)` at line 106; `tasks.*` lines 118-127; `calendar_events.*` 137-141; `calendar_integrations.user_id` 158; `account_mappings.organization_id` 171; `export_batches.*` 184/188; `activity.*` 195-197; `attachments.*` 207-208).
- **Postgres cannot implement these FKs** (`ERROR 42804 ... incompatible types: uuid and text`). The script aborts at the first failing table. Therefore **`schema.sql` as committed cannot reproduce the production DB**, the production DB state is unknowable from the repo, and several documented tables may not exist or may lack the declared constraints.
- RLS: enabled on 15 tables; policies exist. **Missing: any INSERT policy on `profiles`** (only SELECT "View shared profiles" + UPDATE "Users update own profile", lines 333-343). Any client insert to `profiles` is blocked. Since org/member rows FK-reference `profiles`, those inserts cascade-fail.
- `is_org_member`/`get_user_org_role` cast both sides to text (`user_id::text = auth.uid()::text`). Works only if membership `user_id` strings match `auth.uid()::text` exactly. Any membership row created with a fabricated `usr_...`/hash id would be invisible to these functions → org reads silently return nothing.
- `accept_organization_invite` and `get_invite_by_token` are `security definer`; token is 24-byte `getRandomValues` — token entropy is fine, but no email binding and `get_invite_by_token` is granted to `anon`.

### Phase 9 — Local data source-of-truth
**STATUS: FAIL**
`STOCK_KEYS` in `mock-store.ts:33-48`: `foundry_profiles`, `foundry_organizations`, `foundry_selected_org_id`, `foundry_org_members`, `foundry_org_invites`, `foundry_projects`, `foundry_transactions`, `foundry_calendar_events`, `foundry_calendar_integration`, `foundry_account_mappings`, `foundry_export_batches`, `foundry_notes`, `foundry_tasks`, `foundry_activity`, `foundry_current_user_profile`. Every production read path (dashboard, projects, transactions, reports, calendar, settings) queries these keys. Only `foundry_theme` (theme-provider) is legitimately UI-only.

### Phase 10 — PWA / service worker
**STATUS: PASS**
`public/sw.js:39-47` skips caching `/api/*`, `/auth/*`, `supabase.co` hosts, and non-GET. Static-only caching. No authenticated data cached.

### Phase 11 — Data isolation on account switch
**STATUS: FAIL**
`MockStore.signOut()` wipes all `foundry_*` keys; `sessionStorage.clear()`; but **PWA caches are never explicitly cleaned**, and `AuthGuard` eviction of stale orgs only occurs when `remoteOrgs.length > 0` (silent DB failure → stale local orgs survive). Cross-account leakage possible on a shared browser.

### Phase 12 — Invitation token security
**STATUS: WARNING**
Real invites use 24-byte crypto tokens (good). Fallback tokens in `settings/page.tsx:162` are `Date.now()`+`Math.random()` (weak, and never persisted server-side). No email binding (see Phase 5). `get_invite_by_token` granted to `anon` returns invite metadata (org name/currency) to any token holder pre-auth.

### Phase 14 — Real browser multi-account verification
**STATUS: BLOCKED** — no live login, no OAuth, no second account, no DB access in this environment. Prior "manually verified in production" reports (e.g. `docs/final-manual-production-acceptance.md`) cannot be reproduced from this repo and conflict with code-read findings (Phase 5 email check).

### Phase 15 — Real DB/RLS test
**STATUS: BLOCKED** — no credentials.

### Phase 16 — Secret audit
**STATUS: PASS with WARNING**
No `service_role` key, DB password, or private key in repo/`.gitignore`-covered. `lib/supabase-client.ts:5`, `lib/supabase/middleware.ts:12`, `lib/supabase/server.ts:8` contain a hardcoded **placeholder** anon key (`.placeholder` suffix) — invalid if env vars are absent; production bundle (prior session `anon.txt`) contains the **real** anon key, which is normal for a browser app. `.env.example` references `SUPABASE_SERVICE_ROLE_KEY` — the value must never be set as `NEXT_PUBLIC_*`.

### Phase 17 — Vercel env config
**STATUS: NOT TESTED** (no `.env`/`.env.local`/Vercel token). Production bundle proves real URL + anon key are injected at build.

### Phase 19 — Google Calendar integration
**STATUS: FAIL**
`app/api/integrations/google-calendar/route.ts` returns fabricated `g_evt_...` IDs and success booleans without touching Google or Supabase. `MockStore.getCalendarIntegration` (mock-store.ts:711-723) defaults `is_connected: true` on first run and even on the **server** (line 714). Calendar events get fake `google_event_id: g_evt_${Date.now()}` (mock-store.ts:690). No OAuth token storage, no real API calls.

### Phase 20 — Exports & demo-data residue
**STATUS: FAIL**
`features/reports/utils/csv-exporter.ts` / `excel-exporter.ts` / `pdf-exporter.ts` default `orgName: "DailyUsable"`. `lib/supabase-sync.ts:255` falls back to `invite@foundry.app`. `components/org-switcher.tsx:157` "DailyUsable Corp" placeholder. Dicebear avatar seeds. `scripts/verify-*` use `org_1`/`usr_1`/`usr_2`/`alex@foundry.app` fixtures.

---

## 4. FALSE-PASS EVIDENCE (why prior audits are invalid)

`scripts/verify-production-readiness.ts` (full read):
- **34 of 36 items are hardcoded literal `status: "PASS"` strings** with no check executed (e.g. items 2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36).
- Only items 1 (proxy redirect), 3 and 5 (MockStore filters) execute real code — and those test **MockStore/localStorage**, never Supabase.
- Item 13 claims "Join page checks invite.email against currentUser.email" — the code does no such thing (Phase 5). Item 15 claims "RLS on 15 tables" — `schema.sql` cannot be applied (Phase 7/8).
- `scripts/reset-and-verify-clean-database.ts`, `verify-rls-security.ts`, `verify-identity-isolation.ts`, `verify-google-auth-and-invite-links.ts`, `verify-supabase-adversarial-security.ts`, `test-two-account-flow.ts` all import `MockStore` and assert only local behavior.

Docs carrying unsupported claims: `docs/final-production-readiness-audit.md`, `docs/final-manual-production-acceptance.md` (9/9 "manually verified in production"), `docs/phase9-production-smoke-test-report.md`, `docs/end-to-end-security-audit-report.md`, `docs/invitations.md`.

---

## 5. FINDING REGISTER (severity / reproduction / fix / auto-safety)

| # | Severity | Finding | Repro | Fix | Auto-safe? |
|---|----------|---------|-------|-----|------------|
| F1 | CRITICAL | localStorage is the source of truth; Supabase writes silently fail (`try/catch{}`), so cross-device/account data is absent or stale. | Create org on Account A in incognito; sign in as B → no org. | Remove MockStore from production path; make Supabase the only read/write store; add error surfacing (toast), never swallow. | Safe: read-only audit; requires full rewrite |
| F2 | CRITICAL | `ensureUuid` fabricates non-v4 hash UUIDs; `pushOrgCreationToSupabase`/`pushMemberJoinToSupabase` upsert duplicate org/profile/member rows (raw id + uuid). | Inspect `organizations` table after one org creation → 2 rows per org. | Single canonical id per row; generate id server-side (`gen_random_uuid()`), drop dual-upsert, drop `ensureUuid` for ids. | Requires DB cleanup |
| F3 | CRITICAL | `pushMemberJoinToSupabase` writes `created_by: <joining user>` — ownership reassignment on join. | Join org as B → `organizations.created_by` = B. | Never set `created_by` on join; only insert membership. | Schema+code change |
| F4 | CRITICAL | No INSERT RLS policy on `profiles`; org/member FKs reference `profiles(id)` → client-side org/member inserts cascade-fail. | `resolveUserProfile` insert returns RLS error (swallowed). | Add `INSERT` policy (or create profiles via `auth.users` trigger / service-role); verify live. | Requires DB migration |
| F5 | CRITICAL | `schema.sql` internally invalid (`uuid`↔`text` FK mismatches, tables 7–15); cannot be applied; prod DB state unknown. | `psql -f schema.sql` → ERROR 42804. | Reconcile column types to one type; validate by applying to a scratch DB; document actual prod schema. | Requires DB migration |
| F6 | HIGH | Invite acceptance not email-bound (join page + RPC); docs falsely claim otherwise. | Open an invite link with a different account. | Enforce `auth.email() = invite.email` in `accept_organization_invite`; show mismatch UI. | DB RPC change |
| F7 | HIGH | `MockStore.signOut()` deletes all org data; `AuthGuard` evicts stale orgs only when remoteOrgs>0 → cross-account leakage/missing orgs on shared browser. | A creates org, logout, B signs in same browser. | Always evict; refetch per account; no reliance on localStorage. | Rewrite |
| F8 | HIGH | AuthGuard re-pushes org creation on every route change → repeated duplicate upserts. | Navigate 3 routes; watch network. | Remove push from AuthGuard; push once at creation. | Safe |
| F9 | HIGH | Google Calendar integration is entirely fabricated (fake `g_evt_`, stub route, `is_connected:true` default). | Toggle "Connect" in Settings; no OAuth call. | Implement real OAuth + API route or remove feature. | Safe |
| F10 | HIGH | Circular import `mock-store.ts` ↔ `supabase-sync.ts`. | tsc/eslint may flag; runtime deferred so builds pass. | Break cycle (dedicated sync module). | Safe |
| F11 | HIGH | `createInviteInSupabase` returns token even when insert fails; settings persists local-only invite; fallback token `INV_<ts>_<rnd>` non-crypto. | Generate invite offline → DB has none, UI shows a link. | Check insert error; only persist DB invite; use crypto token. | Safe |
| F12 | MEDIUM | Hardcoded placeholder anon key in 3 files; breaks silently if env missing. | `unset NEXT_PUBLIC_SUPABASE_ANON_KEY` → auth dead. | Throw on missing env at startup; keep no placeholder. | Safe |
| F13 | MEDIUM | Demo residue: "DailyUsable" exporter defaults, `invite@foundry.app`, "DailyUsable Corp" switcher, dicebear seeds, `org_1`/`usr_1` fixtures in scripts. | Grep. | Remove all demo fallbacks. | Safe |
| F14 | MEDIUM | `sync_state:"synced"` set optimistically before push; failures swallowed → UI lies about sync. | Offline create tx → shows "synced". | Only set synced after ack; queue offline writes. | Safe |
| F15 | MEDIUM | `is_org_member` compares `user_id::text` to `auth.uid()::text`; fabricated `usr_...` member ids invisible → org data silently hidden. | Membership with fabricated id → reads return nothing. | Enforce real auth ids everywhere; drop fabricated ids. | DB cleanup |
| F16 | LOW | Server-side `createBrowserClient` with in-memory dummy cookies (`supabase-client.ts:8-23`) — latent footgun. | Import from a Server Component → unauthenticated client. | Never create browser client outside browser; use `lib/supabase/server.ts`. | Safe |
| F17 | INFO | PWA: PASS. `sw.js` correctly excludes authenticated endpoints. | — | — | — |

---

## 6. EXPLICITLY NOT TESTED / BLOCKED

- Live Supabase schema/RLS/row inventory (no service-role key, no DB password, no `supabase` CLI, no `.env`). Prior "9/9 manual production acceptance" cannot be reproduced here.
- Real two-account Google OAuth browser test against `https://foundersneverlies.vercel.app`.
- Whether the production DB matches `schema.sql` (evidence strongly suggests it does not).
- Vercel environment variable values (build bundle proves URL + anon key are present; everything else unknown).

## 7. SINGLE SENTENCE

Every reported multi-account org/membership inconsistency is explained by a local-first architecture whose Supabase "sync" layer fabricates IDs, writes duplicate rows, reassigns ownership, and swallows every RLS/FK failure — and the shipped audit scripts that claimed PASS are hardcoded prose that test `MockStore`, not the database.
