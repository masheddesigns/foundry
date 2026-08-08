# Foundry — Google OAuth & Calendar Integration Setup Guide

## 1. Overview
Foundry provides a one-way calendar event sync (**Foundry $\rightarrow$ Google Calendar**).

> [!IMPORTANT]
> **OAuth Secret Protection**: In `supabase/schema.sql`, `calendar_integrations` enforced strict RLS policies (`user_id = auth.uid()`).
>
> In production environments, `access_token` and `refresh_token` MUST be encrypted at rest using server-side AES-256-GCM or Vault/KMS secrets manager before database persistence.

---

## 2. Google Cloud Console Setup Steps

### Step 1: Create OAuth 2.0 Credentials
1. Go to the [Google Cloud Console Credentials Page](https://console.cloud.google.com/apis/credentials).
2. Click **Create Credentials $\rightarrow$ OAuth Client ID**.
3. Application Type: **Web application**.
4. Name: `Foundry Production OAuth Client`.
5. Authorized JavaScript origins:
   - `http://localhost:3000` (Local Dev)
   - `https://your-foundry-domain.vercel.app` (Production)
6. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://your-foundry-domain.vercel.app/api/auth/callback/google`

### Step 2: Enable Google Calendar API Scope
1. Go to **Enabled APIs & Services**.
2. Enable **Google Calendar API**.
3. Add Scope: `https://www.googleapis.com/auth/calendar.events`.

---

## 3. Server API Endpoint Integration (`/api/integrations/google-calendar`)

Foundry posts new events through a server-side route:

```json
POST /api/integrations/google-calendar
{
  "eventId": "evt_1786172813",
  "title": "Founder Strategy Sync",
  "description": "Discuss SpendX Q3 roadmap",
  "startAt": "2026-08-10T10:00:00Z",
  "endAt": "2026-08-10T11:00:00Z"
}
```

The endpoint checks `google_event_id` to prevent duplicate event creation in Google Calendar.
