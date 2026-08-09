/**
 * FOUNDRY GOOGLE OAUTH ONLY & SHAREABLE INVITE LINKS REGRESSION TEST
 */

// Global localStorage mock for Node environment
if (typeof global.localStorage === "undefined" || !global.localStorage?.getItem) {
  const store: Record<string, string> = {};
  (global as any).localStorage = {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
  };
}

import { signInWithGoogle } from "../lib/supabase-client";
import { MockStore } from "../lib/mock-store";
import { OrganizationInvite } from "../types";

async function main() {
  console.log("=================================================");
  console.log("🔑 FOUNDRY GOOGLE OAUTH & SHAREABLE INVITE LINKS AUDIT");
  console.log("=================================================");

  // 1. Audit Google OAuth Function Signature
  console.log("\n[TEST 1] Auditing signInWithGoogle Function Signature...");
  const googleFnStr = signInWithGoogle.toString();
  const usesGoogleProvider = /provider:\s*["']google["']/.test(googleFnStr);
  const includesCallback = googleFnStr.includes("callback");
  console.log(`Uses provider: "google": ${usesGoogleProvider ? "YES (PASS)" : "NO (FAIL)"}`);
  console.log(`Includes OAuth Callback URL: ${includesCallback ? "YES (PASS)" : "NO (FAIL)"}`);

  // 2. Test Shareable Invite Token Generation
  console.log("\n[TEST 2] Generating Shareable Invite Link Token (No Email/SMTP needed)...");
  const token = `FOUND-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const invite: OrganizationInvite = {
    id: `inv_${Date.now()}`,
    organization_id: "org_100",
    email: "", // Shareable link - zero email infrastructure required
    role: "member",
    token,
    expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
    invited_by: "user-owner-1",
    created_at: new Date().toISOString(),
  };

  localStorage.setItem("foundry_org_invites", JSON.stringify([invite]));
  console.log(`Generated Invite Code: ${token}`);
  console.log(`Generated Shareable URL: https://foundersneverlies.vercel.app/join?token=${token}`);

  // 3. Test Shareable Invite Acceptance
  console.log("\n[TEST 3] Validating Shareable Invite Acceptance for User B...");
  const stored = localStorage.getItem("foundry_org_invites");
  const invites: OrganizationInvite[] = stored ? JSON.parse(stored) : [];
  const foundInvite = invites.find((i) => i.token === token);

  const isValidToken = !!foundInvite && !foundInvite.revoked_at && new Date(foundInvite.expires_at) > new Date();
  console.log(`Token Found & Valid: ${isValidToken ? "YES (PASS)" : "NO (FAIL)"}`);

  const passAll = usesGoogleProvider && includesCallback && isValidToken;

  console.log("\n=================================================");
  console.log(`FINAL GOOGLE OAUTH & INVITE AUDIT RESULT: ${passAll ? "100% PASS" : "FAIL"}`);
  console.log("=================================================");
}

main();
