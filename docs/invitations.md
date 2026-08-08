# Foundry Team Invitation Architecture & Security Guide

Foundry supports single-use, role-validated organization invitations that seamlessly authenticate both **brand-new users** and **existing co-founders**.

---

## 📩 1. Complete Invitation User Flows

### Scenario A: Brand-New User Invited to Workspace
```text
Admin sends invite (friend@gmail.com)
            │
            ▼
Email link clicked: /join?token=tok_xyz123
            │
            ▼
Unauthenticated? Redirects to /login?next=/join?token=tok_xyz123
            │
            ▼
User completes Email OTP or Google OAuth
            │
            ▼
Returned to /join?token=tok_xyz123 (Token preserved!)
            │
            ▼
Email Matching Verified & Token Accepted ──► Organization Membership Created ──► Dashboard
```

---

### Scenario B: Existing Foundry User Invited to Workspace
```text
User receives invite link ──► /join?token=tok_xyz123
            │
            ▼
Session Validated ──► Validates token & assigned role (Admin/Member/Viewer)
            │
            ▼
Click "Accept Invitation & Join Workspace" ──► Redirected to Dashboard
```

---

## 🛡️ 2. Invitation Security Rules

1. **Email Matching Guard**:
   If an invitation is sent to `friend@gmail.com` but the active user is logged in as `other@gmail.com`, Foundry displays an explicit warning and offers a one-click **"Sign out and switch account"** button.

2. **Role Security**:
   Invitation roles are strictly restricted to `admin`, `member`, or `viewer`. Primary `owner` status cannot be granted via simple invitation.

3. **Single-Use & Expiration**:
   Invitation tokens expire automatically after 7 days (`expires_at`). Once accepted, `accepted_at` is recorded and the token cannot be reused.

4. **Revocation & Resending**:
   Organization Owners/Admins can view pending invitations, resend tokens, or revoke pending invitations under **Settings $\rightarrow$ Organization $\rightarrow$ Members**.
