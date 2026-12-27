<p align="center">
  <img src="public/logo.png" alt="Foundry Logo" width="88" height="88" style="border-radius: 20px;" />
</p>

<h1 align="center">Foundry — Founders Ledger PWA</h1>

<p align="center">
  A minimalist, high-speed, multi-tenant founder ledger and project workspace built for startup co-founders.<br />
  Answer core financial, split-settlement, and project questions in under 10 seconds.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License" />
  <img src="https://img.shields.io/badge/Next.js-16.3-black" alt="Next.js 16.3" />
  <img src="https://img.shields.io/badge/React-19.2-blue" alt="React 19.2" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-blue" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Tailwind-4.3-38bdf8" alt="Tailwind 4.3" />
  <img src="https://img.shields.io/badge/Vitest-3.2-6E9F18" alt="Vitest 3.2" />
</p>

---

## 🚀 Core Features & Functions

- 💰 **Venture & Personal Financial Intelligence**: Instant visibility into total founder funding, business income, operating expenses, available cash, monthly burn rate, and isolated per-project summaries (`lib/financial-engine.ts`).
- ⚡ **`<3s` Quick-Add & `⌘K` Command Palette**: Expense-first entry sheet (`components/quick-add-sheet.tsx`) and keyboard-driven command menu (`components/command-menu.tsx`) for logging transactions, tasks, notes, and calendar events.
- 🤝 **Pairwise Net Split Settlement**: Automatic "Who owes whom?" net debt calculation, constituent split breakdowns, and settlement confirmation/reversal tracking (`calculateDebts`, `calculateUserBalances`, `getConstituentSplits`).
- 📊 **Accounting & Zoho Books Exports**: One-click **Zoho Books Expense CSV** (with custom Chart of Accounts category mapping in Settings), Standard CSV, multi-tab Excel (`.xlsx`), and PDF statement exports.
- 🏢 **Multi-Tenant Organizations & Invitations**: Workspace switching (`components/org-switcher.tsx`) with 4 member roles (`owner`, `admin`, `member`, `viewer`) and token/link team invitations (`/join`).
- 📝 **Lightweight Project Hub & Planning**: Project-scoped notes, 2-level nested tasks (`Task` → `Subtask`), co-founder calendar/planning view (`/planning`), and activity timeline.
- 🔄 **Live Sync & Offline-Ready PWA**: Supabase Realtime connection indicator in the navbar, offline detection, custom Service Worker (`public/sw.js`), Web App Manifest (`app/manifest.ts`), and full Foundry brand iconography (`public/favicon.ico`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`).
- 🔒 **Database-Level RLS Security**: Enforced via PostgreSQL Row Level Security policies across all Supabase tables.

---

## 🛠️ Technology Stack

- **Framework**: Next.js 16.3 (App Router) & React 19.2
- **Language**: TypeScript 5.9
- **Styling**: Tailwind CSS v4 & PostCSS
- **Backend, Auth & Realtime**: Supabase PostgreSQL, Supabase SSR Auth (Google OAuth + Invite Tokens), & Supabase Realtime
- **State & Queries**: TanStack React Query v5
- **Exports**: SheetJS (`xlsx`) & `pdf-lib`
- **Forms & Validation**: React Hook Form & Zod v4
- **Testing & Linting**: Vitest 3.2 & ESLint 10

---

## 📁 Project Structure

```text
├── app/
│   ├── (auth)/              # Login, onboarding, and workspace invite (/join) routes
│   ├── (dashboard)/         # Home, transactions, projects, planning, reports, settings
│   ├── auth/callback/       # Supabase OAuth callback route
│   ├── layout.tsx           # Root metadata, favicon/PWA icons, and providers
│   └── manifest.ts          # Dynamic PWA Web App Manifest
├── components/              # Navbar, BrandLogo, QuickAddSheet, CommandMenu, AuthGuard, OrgSwitcher
├── features/                # Domain modules: activity, calendar, finance, notes, reports, shared, tasks
├── hooks/                   # Custom React hooks (offline detection, etc.)
├── lib/
│   ├── data/                # Modular Supabase data-access layer (auth, orgs, projects, transactions, settlements, tasks, events)
│   ├── financial-engine.ts  # Pure financial calculation, burn-rate & pairwise debt engine
│   ├── financial-engine.test.ts
│   ├── realtime.tsx         # Supabase Realtime subscription provider & status hook
│   └── zod-schemas.ts       # Runtime input/form validation schemas
├── public/                  # Logo, favicon.ico, PWA icons, and Service Worker (sw.js)
├── supabase/                # Schema (schema.sql), migrations, and SQL diagnostics
└── docs/                    # Architecture, financial model, OAuth, Zoho export & design system docs
```

---

## ⚡ Quickstart & Local Development

1. **Clone the repository**:
   ```bash
   git clone https://github.com/masheddesigns/foundry.git
   cd foundry
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Set your Supabase project credentials in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

4. **Initialize the database**:
   Copy the contents of `supabase/schema.sql` into your Supabase project's SQL Editor and execute it.

5. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

---

## 🧪 Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle (`next build --webpack`) |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint across the repository |
| `npm test` | Run Vitest unit test suite (`lib/financial-engine.test.ts`) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npx tsc --noEmit` | Run TypeScript type checking |

---

## 📜 Database Schema & RLS

`supabase/schema.sql` defines 17 normalized PostgreSQL tables secured with Row Level Security (RLS):
- **Identity & Tenancy**: `profiles`, `organizations`, `organization_members`, `organization_invites`
- **Financial Ledger**: `projects`, `transactions`, `transaction_splits`, `settlements`, `categories`, `attachments`, `account_mappings`, `export_batches`
- **Workspace & Planning**: `tasks`, `project_notes`, `calendar_events`, `calendar_integrations`, `activity`

---

## 📚 Documentation

- [Design System & Brand Tokens](docs/design-system.md)
- [Financial Model](docs/financial-model.md)
- [Authentication](docs/authentication.md) & [Google OAuth Setup](docs/google-oauth-setup.md)
- [Invitations](docs/invitations.md)
- [Zoho Books Export](docs/zoho-books-export.md)
- [V1 Deployment Guide](docs/v1-deployment-guide.md)

---

## 📄 License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.
