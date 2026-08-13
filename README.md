# ⚡ Foundry — Founders Ledger PWA

**Foundry** is a minimalist, high-speed, multi-tenant founder ledger and project workspace built for startup co-founders. It answers core financial and project questions in under 10 seconds.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Next.js](https://img.shields.io/badge/Next.js-16.3-black)
![React](https://img.shields.io/badge/React-19.2-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-blue)
![Tailwind](https://img.shields.io/badge/Tailwind-4.3-38bdf8)

---

## 🚀 Core Features

- 💰 **Venture Position (Net)**: Instant visibility into total founder funding, client revenue, and business expenses.
- ⚡ **`<3s` Add Expense Flow**: Expense-first entry with smart defaults, equal split distribution, and receipt dropzone.
- 🤝 **Pairwise Net Split Settlement**: "Who owes whom?" net debt calculation matrix.
- 📊 **Accounting Exports**: One-click **Zoho Books Expense CSV**, Standard CSV, multi-tab Excel (`.xlsx`), and PDF statement exports.
- 🏢 **Multi-Tenant Organizations**: Workspace tenancy with 4 member roles (`owner`, `admin`, `member`, `viewer`).
- 📝 **Lightweight Project Hub**: Project notes, 2-level nested tasks (`Task` → `Subtask`), priority badges, and activity timeline.
- 🔒 **Database-Level RLS Security**: Enforced via PostgreSQL row-level security functions.
- 📱 **Installable PWA & Offline Support**: Mobile-first glassmorphism design with offline state badges (`synced`, `pending_sync`, `offline`, `sync_failed`).

---

## 🛠️ Technology Stack

- **Framework**: Next.js 16.3 (Turbopack) & React 19.2
- **Language**: TypeScript 7.0
- **Styling**: Tailwind CSS v4 & PostCSS
- **Backend & Auth**: Supabase PostgreSQL & Supabase SSR Auth (Google OAuth, Email Magic Link, Invite Tokens)
- **State & Queries**: TanStack React Query v5
- **Exports**: SheetJS (`xlsx`) & `pdf-lib`
- **Form & Validation**: React Hook Form & Zod v4

---

## 🚀 Quickstart & Local Development

1. **Clone the repository**:
   ```bash
   git clone https://github.com/masheddesigns/foundry.git
   cd foundry
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   ```bash
   cp .env.example .env.local
   ```
   Add your Supabase public credentials to `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://lrdgbkdxnyaobhwdcabn.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

4. **Initialize Database**:
   Copy the contents of `supabase/schema.sql` into your Supabase project's SQL Editor and execute.

5. **Start Development Server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser or local WiFi network.

---

## 📜 Database Schema & RLS

Foundry uses 5 normalized core tables secured by PostgreSQL RLS functions:
1. `profiles`: Founder profiles & metadata
2. `organizations`: Workspaces (`id`, `name`, `slug`, `created_by`)
3. `organization_members`: Memberships (`owner`, `admin`, `member`, `viewer`)
4. `projects`: Venture products
5. `transactions` & `transaction_splits`: 1:N normalized financial ledger

---

## 📄 License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.
