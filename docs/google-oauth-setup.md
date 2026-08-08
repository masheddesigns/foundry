# Google Cloud OAuth & Calendar Setup Guide for Foundry

This guide outlines how to configure Google Cloud OAuth and Google Calendar API access for **Foundry**.

---

## 1. Google Cloud Console Setup

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project named **Foundry Workspace**.
3. Enable the required APIs:
   - **Google Calendar API** (`https://www.googleapis.com/auth/calendar.events`)
   - **Google People API / Identity**

---

## 2. OAuth Consent Screen Configuration

1. Navigate to **APIs & Services** $\rightarrow$ **OAuth consent screen**.
2. Select **External** or **Internal** (for your workspace domain).
3. Fill out App details:
   - **App Name**: `Foundry - Founders Ledger`
   - **User support email**: Your support email
   - **Developer contact**: `security@foundry.app`
4. Add Scopes:
   - `.../auth/calendar.events` (View and edit events on all your calendars)
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`

---

## 3. Create Credentials (OAuth 2.0 Client ID)

1. Go to **Credentials** $\rightarrow$ **Create Credentials** $\rightarrow$ **OAuth client ID**.
2. Application type: **Web application**.
3. **Authorized JavaScript origins**:
   - `http://localhost:3000`
   - `https://your-foundry-domain.vercel.app`
4. **Authorized redirect URIs**:
   - `http://localhost:3000/api/integrations/google-calendar`
   - `https://your-foundry-domain.vercel.app/api/integrations/google-calendar`
   - `https://your-project.supabase.co/auth/v1/callback`

---

## 4. Environment Variables Configuration

Copy your Client ID and Client Secret into `.env.local` (**Never commit Client Secret to GitHub**):

```env
# Public Browser Credentials
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

# Server-Side Only Secrets (Kept strictly on Vercel/Server)
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

---

## 5. Security & Refresh Token Handling

- Google Calendar access tokens expire after 1 hour.
- Foundry stores refresh tokens securely on the server in the `calendar_integrations` table protected by Supabase RLS.
- Browser code only interacts with `/api/integrations/google-calendar` server endpoints.
