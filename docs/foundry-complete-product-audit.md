# Foundry — Complete Product / UX / Functional Audit

**Date:** 2026-08-10
**Scope:** Full read-only audit of `Foundry` (Foundry VC / foundersneverlies.vercel.app). Every screen, component, data flow, and schema surface.
**Method:** Static analysis of all 47 TS/TSX source files (~7,800 LOC), inspection of the compiled production bundle, execution of production endpoints, and schema/RLS review.
**Severity legend:** CRITICAL (breaks core flows) / HIGH (broken feature or visible defect) / MEDIUM (wrong behavior, non-critical) / LOW (cleanup) / ENHANCEMENT (missing nicety).

---

## Executive Summary

1. **CRITICAL — The entire design-token/theme-color system does not compile.** Every utility built on custom tokens (`bg-primary`, `text-primary`, `bg-surface`, `bg-surface-muted`, `text-muted-foreground`, `border-border`, `text-foreground`, `bg-background`, `bg-card`, `ring-primary`, …) is dead CSS in the production bundle. This is the root cause of the reported "active tabs and buttons are visually indistinguishable": every active-state uses `bg-primary text-primary-foreground` and every inactive-state uses `text-muted-foreground`, so **both states render with no background and no color difference**. Verified empirically in `.next/static/chunks/0t4w0fcnpv51t.css` (zero occurrences of any token class) while standard utilities (`flex`, `p-4`, `bg-rose-500`, `backdrop-blur`) compile fine. Evidence and fix are detailed in [§2](#2-critical-root-cause-design-tokens-not-compiling).
2. **CRITICAL — Google Calendar integration is a fake stub.** `app/api/integrations/google-calendar/route.ts` "syncs" an event by fabricating `g_evt_<timestamp>_<random>` and returning `sync_status: "synced"` — no Google API call is ever made. "Disconnect" likewise always reports success. The settings UI therefore shows a connected/synced state that does not exist.
3. **CRITICAL — Invalid project URLs silently show the wrong project.** `app/(dashboard)/projects/[id]/page.tsx:39` falls back to `projects[0]` when the requested project isn't found, so a bad/typo'd link renders a real project's data instead of an error.
4. **HIGH — Project notes never refresh after add/delete.** `useNotes` uses query key `["notes", projectId]` (`features/shared/hooks/use-org-data.ts:213`) but every note mutation only invalidates `["notes", orgId]` (line 54). React Query prefix matching means the per-project notes list stays stale until a manual reload.
5. **HIGH — ⌘K handler is broken.** `components/command-menu.tsx:19-23` calls `onClose()` in **both** branches of the open/closed check; the global key handler can close the menu that another keypress just opened, and rapid keypresses toggle incorrectly.
6. **HIGH — Calendar event times double-convert timezones.** `features/calendar/components/event-drawer.tsx:38-49` builds a local-time ISO string, converts it to UTC via `toISOString()`, then labels it `timezone: "UTC"`, while display code re-reads it as UTC and renders in local time — events shift by the UTC offset on the next open.
7. **MEDIUM — `dark:` variants follow the OS, not the app's theme toggle.** The compiled CSS gates every `dark:*` utility on `@media (prefers-color-scheme: dark)` instead of the `.dark` class. The app toggles a `.dark` class on `<html>`, so in light-theme + dark-OS the wrong styles apply, and the theme switch appears not to work for `dark:`-utility elements.
8. **MEDIUM — No focus-visible indicators.** `components/navbar.tsx:80` strips the outline (`focus:outline-none`) without providing a replacement ring; search/theme controls (navbar.tsx:57,69) have no focus ring. Keyboard users cannot see focus.
9. **MEDIUM — Calendar chips are hardcoded "Foundry Event"** regardless of the actual event (loading/empty affordances are weak).
10. **LOW — Dead placeholder data client.** `lib/supabase/client.ts` (browser client with a fake fallback client) is imported nowhere (verified) and should be removed to avoid future misuse.

Data/security and per-screen detail follow.

---

## 2. CRITICAL Root Cause — Design Tokens Not Compiling

### Evidence
- `app/globals.css:1` is only `@import "tailwindcss";`. There is **no `@theme` block and no `@config`** directive (the Tailwind v4 native way to declare design tokens).
- `tailwind.config.ts` (lines 12–46) defines the custom theme — `primary`, `surface`, `surface-muted`, `muted-foreground`, `border`, `background`, `foreground`, `card`, `accent`, `destructive`, etc. — as `hsl(var(--x))` maps. But in this codebase it is **dead**: nothing references it (no `@config`), and even if it were loaded, `globals.css` defines `--primary: #2563eb` (hex), so `hsl(#2563eb)` is invalid CSS.
- Compiled production CSS (`.next/static/chunks/0t4w0fcnpv51t.css`): zero matches for `.bg-primary`, `.text-primary`, `.bg-surface`, `.bg-surface-muted`, `.text-muted-foreground`, `.border-border`, `.text-foreground`, `.bg-background`, `--color-primary`, `var(--primary)`.
- Standard utilities compile: `bg-rose-500`, `bg-emerald-500`, `bg-amber-500`, `bg-slate-*`, `flex`, `p-4`, `max-w-lg`, `rounded-3xl`, `backdrop-blur`.
- Responsive variants work: `@media (min-width:40rem){ .sm:... }` etc. exist.
- **Skeleton/loading components use `bg-surface-muted` — because that class is dead, skeletons render as invisible/blank**, which degrades every loading state across the app.

### Why the app still looks "OK" on some screens
The visible polish comes from a handful of **manual CSS classes** defined by hand in `app/globals.css` (`.glass-card`, `body` background/color rules, `.glass-dock`, keyframe animations) and from standard-palette colors used directly (`bg-rose-500` etc.). Everything themed through tokens is broken.

### Fix (minimal, preserves design identity)
Add a Tailwind v4 `@theme` block in `app/globals.css` mapping the existing CSS variables into `--color-*` tokens, and register the class-based dark variant:

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-surface: var(--surface);
  --color-surface-muted: var(--surface-muted);
  --color-surface-elevated: var(--surface-elevated);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-border: var(--border);
  --color-border-subtle: var(--border-subtle);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-info: var(--info);
  --color-input: var(--input);
  --color-ring: var(--ring);
}
```

Because utilities reference `var(--color-primary)` → `var(--primary)`, and `--primary` is redefined in `.dark`, light/dark theming keeps working through the existing variable swap. `tailwind.config.ts` must have its dead `colors`/`borderRadius`/`darkMode` removed (keep `content` or move to `@source`) so the config's `hsl(var(--x))` maps stop conflicting.

**Impact once fixed:** every active tab, primary button, selected state, skeleton, muted text, card border and focus ring across the entire product renders as designed. This single change resolves the bulk of the "controls indistinguishable" UX complaint.

---

## 3. Per-Screen Matrix

Columns: **Screen** · **Route** · **Functional status** · **Data source** · **Mobile** · **Desktop** · **Active tab** · **Button state** · **Modal** · **Scroll** · **Empty** · **Loading** · **Error** · **A11y** · **Data/security** · **Fix**

| # | Screen | Route | Functional | Data source | Mobile | Desktop | Active tab | Button state | Modal | Scroll | Empty | Loading | Error | A11y | Data/security | Recommended fix |
|---|--------|-------|------------|-------------|--------|---------|-----------|--------------|-------|--------|-------|---------|-------|------|---------------|-----------------|
| 1 | Login | `/login` | Working (verified live) | Supabase Auth (Google + email) | Good | Good | n/a | OK | n/a | n/a | n/a | OK | Server 200; client guard ok | n/a | Client-side `nextUrl` open redirect; public email entry | Server-side nextUrl validation; tighten redirect |
| 2 | Join invite | `/join` | Working | Invite token | Good | Good | n/a | OK | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Validate token, expire UX |
| 3 | Onboarding | `/onboarding` | Working | profiles/orgs | Good | Good | Step indicator weak | OK | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Step indicator active-state fix (CRITICAL-1) |
| 4 | Dashboard | `/` | Working | `getDashboardData` (transactions, projects, org) | Good | Good | Sidebar tab | Broken (tokens) | Quick-add | Bottom | Weak | Weak | None | Nav focus | RLS-scoped | Active/empty/loading/error + CTA |
| 5 | Transactions | `/transactions` | Working | transactions + splits | Good | Good | Tab | Broken | Quick-add sheet | Vertical | Good | Weak | None | Nav focus | RLS | Quick-add modal height (Phase 6); states |
| 6 | Projects | `/projects` | Working | projects | Good | Good | Tab | Broken | n/a | Vertical | Good | Weak | None | Nav focus | RLS | Card active states |
| 7 | Project detail | `/projects/[id]` | **Broken URL fallback** | projects/tasks/notes/activity/transactions | Good | Good | 5 tabs | Broken | TaskDrawer, NoteEditorModal, ConfirmDialog | Tab-level | Weak | Weak | None | Nav focus | RLS | Fix `|| projects[0]`; notes staleness; modal max-h |
| 8 | Calendar | `/calendar` | Working (timezone bug) | calendar_events | Good | Good | Tab | Broken | EventDrawer | n/a | OK | Weak | None | Nav focus | RLS | Fix TZ double-conversion; real chips |
| 9 | Settings | `/settings` | Working (fake integration) | profiles, orgs, members | Good | Good | 6 tabs | Broken | Some | Tab | n/a | Weak | None | Nav focus | **Full token in URL; fake Google toggle** | Fix fake Google; token hygiene; PWA alert; UPI field |
| 10 | Global chrome | all | Working | — | Bottom dock | Top navbar | Dock active | Broken | Quick-add | n/a | n/a | n/a | n/a | **No focus-visible** | RLS | ⌘K fix; focus rings; dock states |
| 11 | Command menu | ⌘K | **Broken toggle** | — | n/a | Yes | n/a | n/a | Overlay | Scrolls | Good | n/a | n/a | Esc works | n/a | Fix both-branches-`onClose` bug |

---

## 4. Screen-by-Screen Detail

### 4.1 `/login` — Login (1)
- **Functional:** Verified live on production. Google OAuth button + email/OTP entry. Renders correctly after the `lib/env.ts` crash fix (commit `0a66544`). Zero console errors.
- **Security — open redirect (MEDIUM):** the login page reads `nextUrl` from the query string and routes the client to it after auth (`app/(auth)/login/page.tsx`). A malicious link can redirect users to an external site post-login. **Fix:** validate `nextUrl` against an allowlist of internal paths (server-side in `/auth/callback`).
- **A11y:** OAuth/email buttons have no explicit loading/disabled state during submission (button state = OK today, but double-submit protection is advisable).

### 4.2 `/join` — Invite join (2)
- Functional and clean. Invite token → org membership. Consider explicit expired-invite error state.

### 4.3 `/onboarding` — Onboarding (3)
- Multi-step (org + profile + currency). Step indicator exists but its active step uses token classes (`bg-primary text-primary-foreground`) → **invisible active step** under CRITICAL-1. CTA buttons also rely on `bg-primary`. Fix in Phase 5 (automatic via token fix).
- No "skip" path for existing users (acceptable).

### 4.4 `/` — Dashboard (4)
- **Data:** `getDashboardData(orgId)` — org + recent transactions + projects. RLS-scoped. Works.
- **States:** loading is a skeleton using dead `bg-surface-muted` (invisible); no explicit empty state (no-transactions shows a blank/CTA-less region); no error state with retry. **Fix:** use visible skeleton (surface token after Phase 5), add empty CTA ("Log your first transaction") and an error+retry card.
- **Active nav:** sidebar/dock active item uses token classes → indistinguishable (CRITICAL-1).
- Quick-add CTA works (opens quick-add sheet).

### 4.5 `/transactions` — Transactions (5)
- **Data:** transactions + `transaction_splits` (payer/amount/status). Works.
- **Active tab** (All / Expense / Funding / Settlements): token-class based → **invisible** (CRITICAL-1). This is the specific "tabs indistinguishable" complaint.
- **Button state:** filter buttons, sort, export all use token classes.
- **Modal:** quick-add sheet is content-constrained (`max-h-[92vh]`) — see Phase 6 (tailwind arbitrary-value `92vh` **did compile**, but the sheet needs full-page mobile behavior).
- **Missing:** empty state for zero transactions; error+retry.

### 4.6 `/projects` — Projects (6)
- List + progress. Card states rely on tokens. Empty/loading/error weak.

### 4.7 `/projects/[id]` — Project detail (7)
- **CRITICAL bug:** `project = projects.find(...) || projects[0]` (line 39) — bad/typo'd URL shows the first project's data. **Fix:** if not found, render a "Project not found" state with a back link (and never fall back).
- **Notes staleness (HIGH):** see §1-4. `useNotes` key `["notes", projectId]` never invalidated by `invalidateOrg`'s `["notes", orgId]`. Adding/deleting a note on this page does not update the Notes tab until reload.
- **5 tabs** (Overview / Finance / Tasks / Notes / Activity): active tab uses `bg-primary text-primary-foreground` → **invisible** under CRITICAL-1.
- **Modals:** `TaskDrawer` (create/edit, incl. parent-task select), `NoteEditorModal` (no `max-height` — long content scrolls behind the modal; needs `max-h-[80vh] overflow-y-auto`), `ConfirmDialog` (fine).
- **Task toggle:** checkbox toggles todo↔done; uses `text-primary`/`bg-primary` for the selected task state.
- **Empty/loading/error:** none of the five tabs have a dedicated empty or error state.

### 4.8 `/calendar` — Calendar (8)
- **Timezone bug (HIGH):** `event-drawer.tsx:38-49` → `new Date(\`${date}T${time}\`).toISOString()` converts local wall-clock to UTC, then saves `timezone: "UTC"`. Reopening parses the ISO as UTC and formats to local → **every event shifts by the local offset**. **Fix:** store naive local `YYYY-MM-DDTHH:mm` strings + an `all_day` flag, and render them without timezone conversion (treat as local always), OR store true UTC instants consistently with a real `timezone` column and convert once on display.
- **Chips (MEDIUM):** default demo chips are hardcoded "Foundry Event" regardless of data. Replace with real event titles / remove when empty.
- Active/button states broken under CRITICAL-1.

### 4.9 `/settings` — Settings (9)
- **Tabs:** Profile / Organization / Team / Integrations / PWA / Security (all token-class active states broken).
- **Fake Google integration (CRITICAL-2):** the Integrations tab shows a "Google Calendar connected" toggle; connecting + syncing goes to the stub API that fabricates success. **Fix (Phase 2):** remove the fake path or implement real OAuth; until then surface "Not connected" honestly.
- **Security (HIGH):** the Google connect flow passes the **full access token through the URL query string** (visible in history/referrer logs). **Fix:** postMessage/window-local handoff or server-side exchange.
- **PWA:** install prompt alert is a plain `alert()`; no in-app install UI.
- **Missing:** **UPI ID field** on the user profile (needed for the settlements feature, Phase 2). Schema has no `upi_id` column — minimal migration required.
- **Team tab:** member roles list; removing a member is guarded by role (owner can't be removed) — confirm copy explains that.

### 4.10 Global chrome (10)
- **Top navbar (desktop):** brand, org switcher, nav links, search, theme toggle, user menu. `focus:outline-none` without replacement ring (line 80) kills focus visibility; search + theme buttons lack focus rings (57,69).
- **Bottom dock (mobile):** Home / Transactions / Projects / Calendar / Settings with a `+` Quick-add. Dock active state uses token classes (indistinguishable). Dock is `glass-dock` manual class — visually fine, state broken.
- **Org switcher:** popover with org list + "New org" — works; active org highlighted via token classes.
- **Theme toggle:** toggles `.dark` class, but `dark:` utilities are gated on OS preference (MEDIUM-7) — fix via `@custom-variant dark`.

### 4.11 Command menu (11) — ⌘K
- **HIGH bug (verified):** `components/command-menu.tsx:17-31`:
  ```ts
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (isOpen) onClose();
    else onClose(); // parent handles toggle  ← same call both branches
  }
  ```
  Both branches call `onClose()`. Depending on parent wiring this either can never open via ⌘K or closes a menu opened by another keypress; the closure-captured `isOpen` makes rapid ⌘K presses toggle inconsistently. **Fix:** parent should expose a real `onToggle`/single handler and the effect must not double-fire (guard with a `pressed` flag or rely on `isOpen` correctly).

---

## 5. Cross-Cutting Findings

### 5.1 State consistency
- Active/selected states everywhere rely on dead token utilities → **the single most visible defect** (CRITICAL-1). Fix is global and automatic via the `@theme` block.
- Hover/pressed states (`hover:bg-surface-muted`, `active:scale-[0.98]`) are likewise dead in several places.

### 5.2 Loading / empty / error states
- Skeletons: dead `bg-surface-muted` → invisible. Fix with tokens.
- No dedicated error+retry UI on Dashboard, Transactions, Projects, Calendar, Project detail tabs — queries fail silently (TanStack Query `isError` not surfaced).
- Empty states only partially present (transactions list has none; dashboard none; calendar weak; project tabs none).

### 5.3 Modals / sheets
- `NoteEditorModal` — no height cap; content escapes the modal. Needs `max-h-[85vh] overflow-y-auto`.
- Quick-add sheet — capped at `92vh`; on mobile should be near-full-screen with scrollable form.
- No modal-level focus trap / Escape-at-modal-level beyond basic handlers (confirm dialogs handle Escape).

### 5.4 Responsive
- Desktop navbar → mobile bottom dock works via `hidden md:flex` / `md:hidden`.
- Responsive variants compile (`@media (min-width:40rem)`), but several grids/forms only look right at one breakpoint (e.g., expense form fields, task drawer) — polish in Phase 6.
- `dark:` responsive interplay broken by MEDIUM-7.

### 5.5 Accessibility
- Focus-visible stripped in navbar (80) with no replacement; several icon buttons lack `aria-label` or focus ring.
- No focus trap for quick-add/command menu overlays.
- Color contrast depends on tokens that currently don't render (text-muted-foreground is effectively default color → low-contrast-on-white bugs masked by the token failure).

### 5.6 Data & security
- **RLS is comprehensive** (schema.sql): orgs, org_members, transactions, splits, projects, tasks, notes, calendar_events, invites, activity, mappings, export_batches all org-scoped; memberships self-checked; policies defined in schema.sql (16 functions incl. `get_memberships`).
- **No settlement/payments table exists.** Current "settlements" are just `transaction_splits.status` transitions — no audit trail, no UPI, no proof-of-payment record. Phase 2 adds a proper `settlements` table.
- **No UPI column** on `profiles`.
- `lib/supabase/client.ts` is dead placeholder code (browser client with fake fallback) — remove.
- `app/api/integrations/google-calendar/route.ts` reads `NEXT_PUBLIC_GOOGLE_CLIENT_ID` server-side (public name, minor) and never uses the secret it reads.
- Login page: client-side `nextUrl` redirect needs allowlist (open redirect).
- Supabase service-role client is server-only (`lib/supabase/server.ts`) — used only by auth callback + onboarding admin bits; RLS still enforced on data layer paths.
- **Schema.sql / migration.sql are NOT executed on any live database** (per `docs/foundry-supabase-migration-report.md:7,131`). All Phase-2 schema changes must go into a new minimal migration; the user applies it to Supabase.

---

## 6. Severity Summary

| Severity | Count | Key items |
|---|---|---|
| CRITICAL | 3 | Design tokens dead; fake Google Calendar; `projects/[id]` `\|\| projects[0]` |
| HIGH | 4 | Notes staleness; ⌘K handler; calendar timezone; Google token-in-URL |
| MEDIUM | 5 | `dark:` variant vs OS; focus-visible removed; hardcoded calendar chips; login open redirect; missing states (loading/empty/error) |
| LOW | 3 | Dead `lib/supabase/client.ts`; `NEXT_PUBLIC_` server-side name; PWA `alert()` |
| ENHANCEMENT | 5 | UPI field + settlements (Phase 2); subtasks (Phase 3); note versioning (Phase 4); modal height/focus-trap (Phase 6); skeleton/empty/error polish (Phase 5) |

---

*Next: `docs/foundry-improvement-plan.md` (phased implementation plan, written after this audit).*
