/**
 * FOUNDRY IDENTITY ISOLATION & ZERO-ORG SECURITY AUDIT SUITE
 */

import { MockStore } from "../lib/mock-store";
import { resolveUserProfile } from "../lib/supabase-client";

async function main() {
  console.log("=================================================");
  console.log("🔒 FOUNDRY CANONICAL IDENTITY & DATA ISOLATION AUDIT");
  console.log("=================================================");

  // 1. Dynamic User Profile Resolution Test
  console.log("\n[TEST 1] Testing dynamic profile resolution for new user...");
  const newUser = {
    id: "uuid-user-b-9999",
    email: "new-user-123@example.com",
    user_metadata: { full_name: "New Founder B" },
  };

  const profileB = await resolveUserProfile(newUser);
  console.log(`Profile Resolved ID: ${profileB.id}`);
  console.log(`Profile Name: ${profileB.name}`);
  console.log(`Profile Email: ${profileB.email}`);
  const passProfile = profileB.id === "uuid-user-b-9999" && profileB.name === "New Founder B" && profileB.email === "new-user-123@example.com";
  console.log(`Result: ${passProfile ? "PASS" : "FAIL"}`);

  // 2. Zero-Org Isolation Test for New User
  console.log("\n[TEST 2] Testing zero-org membership isolation for User B...");
  const userBOrgs = MockStore.getOrganizationsForUser("uuid-user-b-9999");
  console.log(`User B Orgs Count: ${userBOrgs.length}`);
  const passZeroOrg = userBOrgs.length === 0;
  console.log(`Result: ${passZeroOrg ? "PASS — Clean zero-org state for new account" : "FAIL — Leaked organizations!"}`);

  // 3. Demo Data Isolation Test
  console.log("\n[TEST 3] Verifying no Alex Founder / DailyUsable fallback for User B...");
  MockStore.setCurrentProfile(profileB);
  const activeOrgs = MockStore.getOrganizations();
  const passNoLeak = !activeOrgs.some((o) => o.name === "DailyUsable" || o.slug === "dailyusable");
  console.log(`Active Orgs returned for User B: ${activeOrgs.length}`);
  console.log(`Result: ${passNoLeak ? "PASS — 0 demo org leakage" : "FAIL — Leaked DailyUsable demo org!"}`);

  console.log("\n=================================================");
  console.log(`FINAL AUDIT RESULT: ${passProfile && passZeroOrg && passNoLeak ? "100% PASS" : "FAIL"}`);
  console.log("=================================================");
}

main();
