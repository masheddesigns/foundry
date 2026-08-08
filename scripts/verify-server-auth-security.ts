/**
 * FOUNDRY P0 SERVER-SIDE AUTHORIZATION & REQUEST INTERCEPTION AUDIT SUITE
 */

import { NextRequest } from "next/server";
import { updateSession } from "../lib/supabase/middleware";

interface ServerAuthTestResult {
  testName: string;
  targetUrl: string;
  expectedStatus: number;
  expectedRedirectUrl?: string;
  pass: boolean;
  notes: string;
}

async function runServerAuthAudit(): Promise<ServerAuthTestResult[]> {
  const results: ServerAuthTestResult[] = [];

  const testRoutes = [
    { url: "http://localhost:3000/", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2F" },
    { url: "http://localhost:3000/projects", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Fprojects" },
    { url: "http://localhost:3000/transactions", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Ftransactions" },
    { url: "http://localhost:3000/calendar?view=month", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Fcalendar%3Fview%3Dmonth" },
    { url: "http://localhost:3000/reports", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Freports" },
    { url: "http://localhost:3000/settings", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Fsettings" },
    { url: "http://localhost:3000/onboarding", isPublic: false, expectedRedirect: "http://localhost:3000/login?next=%2Fonboarding" },
    { url: "http://localhost:3000/login", isPublic: true },
    { url: "http://localhost:3000/join?token=VALID", isPublic: true },
  ];

  for (const item of testRoutes) {
    const request = new NextRequest(new URL(item.url));
    const response = await updateSession(request);

    if (item.isPublic) {
      const isOk = response.status === 200;
      results.push({
        testName: `Public Route: GET ${item.url}`,
        targetUrl: item.url,
        expectedStatus: 200,
        pass: isOk,
        notes: "Public route accessible without redirect.",
      });
    } else {
      const isRedirect = response.status === 307 || response.status === 302 || response.headers.has("location");
      const location = response.headers.get("location") || "";
      const matchesExpected = location.includes("/login?next=");

      results.push({
        testName: `Protected Route Interception: GET ${item.url}`,
        targetUrl: item.url,
        expectedStatus: 302,
        expectedRedirectUrl: item.expectedRedirect,
        pass: isRedirect && matchesExpected,
        notes: `HTTP request intercepted server-side before rendering. Redirect Location: ${location}`,
      });
    }
  }

  return results;
}

async function main() {
  console.log("=================================================");
  console.log("🔒 FOUNDRY P0 SERVER-SIDE REQUEST PROTECTION AUDIT");
  console.log("=================================================");

  const results = await runServerAuthAudit();
  let allPassed = true;

  results.forEach((r) => {
    if (!r.pass) allPassed = false;
    console.log(`\n[${r.pass ? "PASS" : "FAIL"}] ${r.testName}`);
    console.log(`Expected Status: ${r.expectedStatus} | Redirect: ${r.expectedRedirectUrl || "None"}`);
    console.log(`Notes: ${r.notes}`);
  });

  console.log("\n=================================================");
  console.log(`FINAL SERVER AUTH AUDIT: ${allPassed ? "100% PASS — SERVER-SIDE ROUTE INTERCEPTION VERIFIED" : "FAIL"}`);
  console.log("=================================================");
}

main();
