# Foundry Authentication & Passwordless Security Guide

Foundry v1 implements passwordless authentication powered by **Supabase Auth**, supporting **Passwordless Email OTP** (`signInWithOtp`) and **Google OAuth 2.0**.

---

## 🔐 1. Authentication Methods Overview

| Method | Status | Configuration |
| :--- | :---: | :--- |
| **Passwordless Email OTP** | **ENABLED** | Native Supabase Auth (`signInWithOtp`) with 6-digit numeric verification code. |
| **Google OAuth 2.0** | **ENABLED** | Native Supabase OAuth provider (`signInWithOAuth`). |
| **Mobile Phone SMS OTP** | **DISABLED / COMING LATER** | Requires third-party SMS Gateway (Twilio/Vonage). Displayed as *"Coming later"*. |

---

## 📧 2. Email OTP Configuration & Template Setup

To configure 6-digit numeric OTP in your **Supabase Dashboard**:

1. Open your **Supabase Dashboard** $\rightarrow$ **Authentication** $\rightarrow$ **Email Templates**.
2. Click **Magic Link** (or **Confirm Signup**).
3. In the message body, ensure the numeric code token variable `{{ .Token }}` is present:

```html
<h2>Your Foundry Verification Code</h2>
<p>Enter this 6-digit code to sign in to Foundry:</p>
<h1 style="font-size: 32px; font-weight: bold; letter-spacing: 4px;">{{ .Token }}</h1>
<p>This code expires in 10 minutes.</p>
```

4. Click **Save**.

---

## 🌐 3. Google OAuth & Redirect URL Configuration

### Authorized Redirect URLs in Supabase
In **Supabase Dashboard** $\rightarrow$ **Authentication** $\rightarrow$ **URL Configuration**:
- **Site URL**: `https://foundersneverlies.vercel.app`
- **Redirect URLs**:
  - `https://foundersneverlies.vercel.app/auth/callback**`
  - `https://foundersneverlies.vercel.app/join**`
  - `http://localhost:3000/auth/callback**`
  - `http://localhost:3000/join**`

---

## 🛡️ 4. Security & Environment Variables

| Variable | Scope | Purpose |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Client & Server) | Supabase project endpoint. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Client & Server) | Anon key protected by PostgreSQL RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | **SERVER ONLY** | Admin secret key. Never exposed to browser or client components! |

---

## 📈 5. Production SMTP & Rate Limits

- **Built-in Supabase SMTP**: Default rate limit is ~30 emails per hour for development.
- **Production Recommendation**: Connect a custom SMTP provider (Resend, SendGrid, or Postmark) in **Supabase Dashboard** $\rightarrow$ **Authentication** $\rightarrow$ **SMTP Settings** for unlimited transactional email delivery.
