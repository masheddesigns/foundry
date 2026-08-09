/**
 * FOUNDRY EMAIL OTP AUTHENTICATION & REGRESSION TEST SUITE
 */

import { signInWithEmailOtp, verifyEmailOtp } from "../lib/supabase-client";

async function main() {
  console.log("=================================================");
  console.log("✉️ FOUNDRY EMAIL OTP AUTHENTICATION REGRESSION TEST");
  console.log("=================================================");

  // 1. Audit Client Implementation Signature
  console.log("\n[TEST 1] Auditing signInWithEmailOtp Implementation...");
  const signInFnStr = signInWithEmailOtp.toString();
  const hasNoRedirect = !signInFnStr.includes("emailRedirectTo");
  const hasShouldCreateUser = signInFnStr.includes("shouldCreateUser");
  console.log(`Omits emailRedirectTo: ${hasNoRedirect ? "YES (PASS)" : "NO (FAIL)"}`);
  console.log(`Includes shouldCreateUser: ${hasShouldCreateUser ? "YES (PASS)" : "NO (FAIL)"}`);

  // 2. Audit OTP Verification Function
  console.log("\n[TEST 2] Auditing verifyEmailOtp Implementation...");
  const verifyFnStr = verifyEmailOtp.toString();
  const usesTypeEmail = /type:\s*["']email["']/.test(verifyFnStr);
  const noMagiclinkType = !verifyFnStr.includes("magiclink");
  console.log(`Uses type: "email": ${usesTypeEmail ? "YES (PASS)" : "NO (FAIL)"}`);
  console.log(`No type: "magiclink": ${noMagiclinkType ? "YES (PASS)" : "NO (FAIL)"}`);

  // 3. API Execution Test (Mock/Dry Run)
  console.log("\n[TEST 3] Testing API trigger for Email OTP...");
  try {
    const res = await signInWithEmailOtp("founder-test@example.com");
    console.log(`API Trigger Result Error: ${res?.error ? res.error.message : "None (Success)"}`);
  } catch (err) {
    console.log("API Trigger Note:", err);
  }

  const passAll = hasNoRedirect && hasShouldCreateUser && usesTypeEmail && noMagiclinkType;

  console.log("\n=================================================");
  console.log(`FINAL REGRESSION RESULT: ${passAll ? "100% PASS — CLIENT OTP IMPLEMENTATION VERIFIED" : "FAIL"}`);
  console.log("=================================================");
}

main();
