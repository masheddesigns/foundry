# Foundry v1 — Private Beta Deployment & Usage Guide

## 1. Executive Summary
Foundry v1 is now frozen and prepared for deployment as a **Private Beta** for your 3-person co-founder team.

```
Vercel (Next.js PWA)
   │
   └── Supabase
       ├── Auth (Google OAuth + Email Magic Link)
       ├── PostgreSQL (15 Normalized Tables with RLS)
       └── Storage (Receipt Attachments)
```

---

## 2. Co-Founder 3-Person Workflow Mapping

| Navigation Section | Primary Founder Question Answered |
| :--- | :--- |
| **Home (Dashboard)** | *How much cash do we have available and what is our burn rate?* |
| **Projects** | *What venture products are we building and how much does each cost?* |
| **Tasks & Notes** | *What execution items need to happen and what technical decisions were made?* |
| **Calendar** | *When are upcoming deadlines, strategy syncs, and venture events?* |
| **Finance (Transactions)** | *What did we spend, who paid out-of-pocket, and who owes whom?* |
| **Reports** | *Where does our capital go? Export for Zoho Books, Founder Settlements, Excel & PDF.* |
| **Settings** | *Who has team access, what are our account mappings, and how is theme configured?* |

---

## 3. Deployment Steps

### A. Supabase Setup
1. Create a new project on [Supabase](https://supabase.com).
2. Open **SQL Editor** and run the complete [`supabase/schema.sql`](file:///Users/sivek/Documents/Daily%20Usable%20X/supabase/schema.sql) script.
3. In **Authentication $\rightarrow$ Providers**, enable:
   - Google OAuth (Client ID & Client Secret)
   - Email OTP / Magic Link
4. In **Storage**, create a bucket named `receipts` (Public/Private as desired).

### B. Vercel Deployment
1. Import the GitHub repository [`https://github.com/masheddesigns/foundry`](https://github.com/masheddesigns/foundry) into [Vercel](https://vercel.com).
2. Configure Environment Variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://lrdgbkdxnyaobhwdcabn.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

> **Google Calendar note:** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (still listed in `.env.example`) are **inert placeholders**. No OAuth route, refresh flow, or sync job exists in the codebase yet — no code reads those variables. Events are stored in Foundry and surface honestly as "Foundry only"; the settings page reports the calendar as "Not connected". These variables are only required once the Google Calendar delivery feature is actually built (OAuth consent/redirect + Google Calendar API `calendar.events` scope + a sync job that flips `calendar_events.sync_status`), so do not set them expecting sync to turn on.

3. Deploy!

---

## 4. 2–4 Week Private Beta Protocol

During your team's 2–4 week internal trial:
1. **Log All Out-of-Pocket Expenses**: Every co-founder logs expenses in real-time.
2. **Weekly Founder Settlement**: On Fridays, visit **Reports $\rightarrow$ Founder Settlements** to view the pairwise net debt matrix and settle co-founder balances.
3. **Monthly Zoho Export**: Download **Export for Zoho Books** CSV and import into Zoho Books.
4. **Log Feature Gaps**: Whenever a team member asks *"Why can't Foundry do X?"*, record it in a shared note for the Phase 7 backlog.
