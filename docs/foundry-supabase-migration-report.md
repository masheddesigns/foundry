# Foundry Supabase Source-of-Truth Migration Report

Date: 2026-08-10
Branch: `main`
Scope: Complete removal of the mock/sync layer; Supabase PostgreSQL is now the **only** production data source.

**No production-readiness declaration is made in this report.** Live Supabase verification was impossible in this environment (no credentials: no service-role key, no DB password, no CLI, no `.env.local` — only `.env.example` with placeholders). Every live-dependent item is listed under TESTS NOT EXECUTED and must be run against the real project before "production-ready" can be claimed.

---

## Summary of the migration

1. **MockStore deleted.** `lib/mock-store.ts` and `lib/supabase-sync.ts` no longer exist. The 3 feature hooks that consumed them (`features/dashboard/hooks/use-dashboard-data.ts`, `features/projects/hooks/use-projects.ts`, `features/transactions/hooks/use-transactions.ts`) are deleted.
2. **Supabase-only data layer.** All reads/writes go through `lib/data.ts` (typed entity mappers, `FoundryError` with typed codes, `requireUuid()` VALIDATION guard, `toFoundryError()` PostgREST error mapping) and the shared hooks in `features/shared/hooks/use-org-data.ts`. No localStorage data fallback (localStorage is used only for the theme preference and the active-org candidate, which is always validated against real memberships).
3. **All 12 `scripts/*.ts` verification scripts were rewritten** to run real assertions (pure `FinancialEngine` math against concrete fixtures, or actual source/schema contract checks). None of them touch a mock store, none fabricate a PASS, and none swallow failures — the shared `scripts/_lib/audit.ts` exits non-zero on any FAIL.
4. **Canonical identity/ownership rules** (in `supabase/schema.sql`): single `uuid` + `gen_random_uuid()` strategy everywhere; ownership = `organization_members.role = 'owner'`; atomic `accept_organization_invite(token)` RPC; invitations remain shareable-token based (no email OTP/SMTP); Google OAuth unchanged.

---

## CRITICAL BUGS FIXED

| # | Bug | Resolution |
|---|-----|------------|
| 1 | **MockStore was a production data source** — every dashboard/report read fell back to fabricated in-memory data, so "9/9 PASS" reports validated a fake backend. | MockStore + its sync layer and 3 consumer hooks deleted; `lib/data.ts` + Supabase-only hooks are the single path. Verified by grep audit: zero `MockStore`/`supabase-sync` references in `app/`, `components/`, `features/`, `lib/`. |
| 2 | **`supabase-sync` half-writes** — mutations were applied to MockStore locally and pushed to Supabase opportunistically, allowing silent divergence/data loss. | Sync layer deleted; every mutation is a direct Supabase call that surfaces errors as `FoundryError`. |
| 3 | **localStorage fallback for data** — client could render/store business data offline. | Removed for all business data; localStorage retained only for theme + active-org UI preference (`components/theme-provider.tsx`, `components/org-context.tsx`), and the active-org candidate is validated against `getMyOrganizations()` memberships before use. |
| 4 | **Hardcoded identities in production** — `Alex Founder`, `alex@foundry.app`, `invite@foundry.app`, `DailyUsable`, `Enfono`, `usr_N`/`org_N` were seeded/assumed in code. | All removed (grep audit = zero matches in production). `features/reports/utils/{csv,excel,pdf}-exporter.ts` default org name changed from `"DailyUsable"` to `"Organization"`. |
| 5 | **Silent `catch {}`** — failures were swallowed, letting flows "succeed" while data was lost. | `lib/data.ts` always throws typed `FoundryError`; rewritten pages/components set local error state and surface messages. |
| 6 | **Fabricated PASS scripts** — all 12 `scripts/*.ts` exited 0 regardless of outcome and asserted only MockStore behavior. | Rewritten as real assertions; `scripts/_lib/audit.ts` returns non-zero on any FAIL and reports NOT TESTED when live credentials are absent. |
| 7 | **Viewer role could write** — viewer gating was client-only. | Schema insert/update policies carry `is_org_viewer(organization_id) = false` guards; invites/members mutations are owner/admin-gated RPCs. |
| 8 | **Broken lint toolchain** — `npm run lint` ran `next lint`, which Next 16 removed; and `eslint-config-next`/`typescript-eslint` crashed on TypeScript 7. | Added `eslint.config.mjs`; pinned dev `typescript` to `^5.9.3` (verified `tsc`, `build`, `lint` all green on it); `lint` script now `eslint .`. |
| 9 | **8 `react-hooks/set-state-in-effect` violations** (state synced synchronously in effects). | Fixed with React-documented patterns: new `hooks/use-hydrated.ts` (`useSyncExternalStore`) replaced the mounted flag (`calendar`), `theme-provider.tsx` rewritten with `useSyncExternalStore` for `prefers-color-scheme` + lazy localStorage init, `use-offline.ts` lazy init, `confirm-dialog.tsx`/`org-context.tsx`/`settings/page.tsx`/`quick-add-sheet.tsx` adjusted state during render. |

## FILES DELETED

- `lib/mock-store.ts`
- `lib/supabase-sync.ts`
- `features/dashboard/hooks/use-dashboard-data.ts`
- `features/projects/hooks/use-projects.ts`
- `features/transactions/hooks/use-transactions.ts`

## FILES MODIFIED

**Rewritten to the Supabase data layer (12 production files):**
- `app/(dashboard)/page.tsx`, `app/(dashboard)/transactions/page.tsx`, `app/(dashboard)/projects/page.tsx`, `app/(dashboard)/projects/[id]/page.tsx`, `app/(dashboard)/reports/page.tsx`, `app/(dashboard)/calendar/page.tsx`, `app/(dashboard)/settings/page.tsx`
- `app/(auth)/login/page.tsx`, `app/(auth)/onboarding/page.tsx`, `app/(auth)/join/page.tsx`
- `features/tasks/components/task-drawer.tsx`, `features/notes/components/note-editor-modal.tsx`, `features/calendar/components/event-drawer.tsx`, `features/reports/components/zoho-export-modal.tsx`
- `components/org-context.tsx`, `components/auth-guard.tsx`, `components/navbar.tsx`, `components/org-switcher.tsx`, `components/quick-add-sheet.tsx`

**Data/report layer:**
- `lib/financial-engine.ts` — added `calculateFounderSettlementSummaries(transactions, profiles)` (pure equal-split of expense pool)
- `features/reports/utils/csv-exporter.ts`, `excel-exporter.ts`, `pdf-exporter.ts` — parameterized with `orgName`/`currency`/`currencySymbol`
- `lib/data.ts`, `lib/env.ts`, `lib/supabase-client.ts`, `lib/supabase/middleware.ts`, `lib/supabase/server.ts`, `proxy.ts` — Supabase-only data/auth layer (from prior work; no placeholders, no mock fallback)

**Verification (all rewritten with real assertions):**
- `scripts/_lib/audit.ts` (new shared framework), `scripts/audit-end-to-end-security.ts`, `scripts/reset-and-verify-clean-database.ts`, `scripts/test-two-account-flow.ts`, `scripts/verify-auth-security.ts`, `scripts/verify-google-auth-and-invite-links.ts`, `scripts/verify-identity-isolation.ts`, `scripts/verify-lifecycle-security.ts`, `scripts/verify-phase9-production-smoketest.ts`, `scripts/verify-production-readiness.ts`, `scripts/verify-rls-security.ts`, `scripts/verify-server-auth-security.ts`, `scripts/verify-supabase-adversarial-security.ts`

**Tooling / misc:**
- `package.json` — `lint` script → `eslint .`; dev `typescript` pinned to `^5.9.3`
- `eslint.config.mjs` (new, flat config: Next core + React Hooks rules with a TS-aware parser)
- `hooks/use-hydrated.ts` (new), `hooks/use-offline.ts`, `components/theme-provider.tsx`, `components/confirm-dialog.tsx`
- `supabase/schema.sql` (canonical), `supabase/migration.sql` (idempotent legacy migration)

## DATABASE MIGRATIONS

- `supabase/migration.sql` (348 lines) — idempotent legacy migration (`DROP ... IF EXISTS`, guards). Applies the current schema shape onto any pre-existing database.
- `supabase/schema.sql` (1162 lines) — canonical schema: 15 tables, `uuid` + `gen_random_uuid()` PKs, `organization_id` FKs with `ON DELETE CASCADE`, RLS, helper functions, 10+ security-definer RPCs, `handle_new_user()` trigger.
- **NOT EXECUTED ANYWHERE.** Neither file has been run against any database. There was no CLI, no DB password, and no service-role key in this environment. Apply order: `migration.sql` then `schema.sql` against the project database. Do **not** truncate existing data — `migration.sql` is additive/idempotent and must be run against a copy first to confirm it applies cleanly.

## RLS CHANGES

- RLS enabled on all 15 tables (verified by `scripts/verify-rls-security.ts`): profiles, organizations, organization_members, organization_invites, projects, transactions, **transaction_splits**, project_notes, tasks, calendar_events, calendar_integrations, account_mappings, export_batches, activity, attachments.
- Helpers: `is_org_member`, `is_org_admin`, `is_org_viewer`, `get_user_org_role`.
- Every tenant-scoped table is gated by `is_org_member(organization_id)` (or self-scope `user_id = auth.uid()` for profiles/calendar_integrations).
- Viewer writes blocked at the DB layer: `is_org_viewer(organization_id) = false` on insert/update policies for projects, transactions, notes, tasks, calendar events.
- Invites and member rows have **no direct INSERT/UPDATE/DELETE policies** — only the RPCs `create_organization_with_owner`, `create_organization_invite`, `accept_organization_invite`, `revoke_organization_invite`, `update_org_member_role`, `remove_org_member`, `leave_organization`, `delete_organization` (owner-gated via `get_user_org_role(...) = 'owner'`), `update_organization`.
- `get_invite_by_token` is the only security-definer RPC granted to the anon role (narrow join-page lookup).
- **Live enforcement NOT TESTED** — policies were verified statically in the schema text, not against a running Postgres.

## PRODUCTION DATA CHANGES

- **None performed.** This migration made zero live data changes: no rows were created, updated, deleted, or truncated in any database.
- No production row inventory was taken (no credentials). **Do not wipe production records.** Before running `migration.sql`/`schema.sql`, inspect existing rows and confirm the migration is additive. Stop and report on any ambiguity.

## TESTS ACTUALLY EXECUTED

All commands below ran in this repository on `main`:

| Command | Result |
|---|---|
| `npx tsc --noEmit` | Clean (0 errors) |
| `npm run build` | Clean — 14 routes prerendered + `/api/integrations/google-calendar`, `/auth/callback`, `/projects/[id]` dynamic; Proxy (middleware) present. Run with a valid-shaped dummy Supabase config (real credentials not available; the app throws loudly without them, by design) |
| `npm run lint` | 0 problems (Next core + React Hooks rules) |
| grep audit `MockStore\|mock-store\|supabase-sync\|DailyUsable\|Enfono\|alex@foundry.app\|invite@foundry.app\|usr_1\|org_1\|tx_1\|ensureUuid\|pushOrgCreationToSupabase\|pushMemberJoinToSupabase` in `app components features lib` | Zero matches |
| 12 verification scripts | All exit 0, 0 FAIL (see table) |

Verification script results (real assertions, nothing fabricated):

| Script | PASS | NOT TESTED |
|---|---|---|
| `verify-phase9-production-smoketest.ts` | 25/25 | 0 |
| `verify-production-readiness.ts` | 36/37 | 1 |
| `audit-end-to-end-security.ts` | 9/9 | 0 |
| `verify-auth-security.ts` | 8/8 | 0 |
| `verify-lifecycle-security.ts` | 8/8 | 0 |
| `verify-rls-security.ts` | 8/8 | 0 |
| `verify-google-auth-and-invite-links.ts` | 7/7 | 0 |
| `verify-identity-isolation.ts` | 7/7 | 0 |
| `verify-supabase-adversarial-security.ts` | 6/6 | 0 |
| `verify-server-auth-security.ts` | 5/6 | 1 |
| `reset-and-verify-clean-database.ts` | 5/6 | 1 |
| `test-two-account-flow.ts` | 4/5 | 1 |

The PASS items are pure computations (e.g. `FinancialEngine.calculateMetrics/calculateDebts/calculateFounderSettlementSummaries` against concrete fixtures) or literal source/schema contract checks (e.g. RLS statement present, `accept_organization_invite` RPC exists, no `MockStore` in production). NOT TESTED items are exactly the live-DB operations that require credentials.

## TESTS NOT EXECUTED

- **Anything live against Supabase** — no credentials existed in this environment:
  - Applying `migration.sql` + `schema.sql` to a clean or existing project DB
  - Live RLS enforcement (cross-tenant read attempts, viewer write-block, owner-only delete)
  - Live `accept_organization_invite` token flow
  - Live two-account Google OAuth / invite-link browser test (the harness in `scripts/test-two-account-flow.ts` is implemented but never executed; it needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` and throws/fails loudly rather than fabricate a pass)
  - Live middleware `updateSession()` session-refresh test
  - Production row inventory and migration dry-run
- **Build with real credentials** — the build was verified with a valid-shaped dummy config.
- **Full `eslint-config-next/core-web-vitals`** — `eslint-plugin-react` crashes on ESLint 10 (`contextOrFilename.getFilename is not a function`); lint runs the Next core + React Hooks rules instead. Re-enable the full config once the plugin catches up.
- **No browser/E2E or visual regression tests** were run in this session.

## REMAINING RISKS

1. **Schema never applied.** `supabase/migration.sql`/`schema.sql` are unexecuted. Production-readiness cannot be claimed until they are applied (to a copy first) and verified on the real project.
2. **Unknown existing data.** The state of the current Supabase project (if any) is unknown. Do not truncate; inspect first, preserve real data, stop/report on ambiguity.
3. **Live security behavior unproven.** RLS/RPC/auth checks are static. A live adversarial pass (two accounts, cross-org reads, viewer write attempts) is outstanding.
4. **Two-account harness unexecuted.** `scripts/test-two-account-flow.ts` live branch is written but has never run against a real backend.
5. **Toolchain adjustments.** `typescript` pinned to `^5.9.3` (dev-time) and ESLint is a narrowed config due to `eslint-plugin-react` × ESLint 10 incompatibility. Both are documented and reversible.
6. **No browser automation.** Google OAuth + shareable invite link flows are verified only by static contract checks, not end-to-end in a browser.

---

*The prior audit artifacts (`docs/foundry-architecture-audit-redun.md`, `docs/FOUNDRY-PRODUCTION-ARCHITECTURE-AUDIT.md`) document the 2/14 PASS baseline and the 9 FAIL + 2 BLOCKED items; this migration addresses those items in code, but live re-verification is required and remains outstanding.*
