/**
 * RC10 analytics regression tests — verifies calculateAnalytics correctness.
 * Run: npx tsx scripts/test-analytics.ts
 */
import { FinancialEngine } from "../lib/financial-engine";
import type { Transaction, Project, Profile } from "../types";

function mkTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(36).slice(2),
    organization_id: "org-1",
    type: "expense",
    scope: "project",
    project_id: null,
    amount: 0,
    currency: "INR",
    category: "Other",
    description: null,
    paid_by: "founder-a",
    splits: [],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date().toISOString(),
    created_by: "founder-a",
    ...overrides,
  };
}

const projects: Project[] = [
  { id: "proj-1", organization_id: "org-1", name: "Alpha", emoji: "🚀", color: "#fff", is_active: true, is_archived: false },
];
const profiles: Profile[] = [
  { id: "founder-a", name: "Arron", email: "a@x.co" },
  { id: "founder-b", name: "Sivek", email: "b@x.co" },
];

let pass = 0, fail = 0;
function check(name: string, actual: number, expected: number) {
  const ok = Math.abs(actual - expected) < 0.01;
  if (ok) { pass++; console.log(`  ✅ ${name}: ${actual}`); }
  else { fail++; console.log(`  ❌ ${name}: got ${actual}, expected ${expected}`); }
}

// TEST 1: Revenue 10k, Funding 5k, Expense 3k
console.log("TEST 1: basic money in/out");
let tx = [
  mkTx({ type: "income", amount: 10000, category: "Revenue" }),
  mkTx({ type: "funding", amount: 5000, category: "Founder Funding", paid_by: "founder-a" }),
  mkTx({ type: "expense", amount: 3000, category: "Cloud" }),
];
let a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Revenue", a.moneyIn.revenue, 10000);
check("Funding", a.moneyIn.founderFunding, 5000);
check("Expenses", a.moneyOut.operatingExpenses, 3000);

// TEST 2: personal income 10k + project revenue 20k → revenue 20k
console.log("TEST 2: personal isolation");
tx = [
  mkTx({ type: "income", amount: 20000, category: "Revenue", scope: "project" }),
  mkTx({ type: "income", amount: 10000, category: "Salary", scope: "personal" }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Revenue (personal excluded)", a.moneyIn.revenue, 20000);

// TEST 3: funding never appears in revenue
console.log("TEST 3: funding ≠ revenue");
tx = [mkTx({ type: "funding", amount: 5000, category: "Founder Funding" })];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Funding", a.moneyIn.founderFunding, 5000);
check("Revenue (should be 0)", a.moneyIn.revenue, 0);

// TEST 4: settlement never in expenses (settlements are separate table, but verify no expense)
console.log("TEST 4: no settlement in expenses (N/A — separate table)");
// settlements are a separate table; they never reach transactions.

// TEST 5: reversed settlement doesn't affect analytics (N/A — settlements aren't transactions)

// TEST 6: deleted transaction excluded
console.log("TEST 6: deleted excluded");
tx = [
  mkTx({ type: "income", amount: 10000, category: "Revenue" }),
  mkTx({ type: "income", amount: 99999, category: "Revenue", deleted_at: new Date().toISOString() }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Revenue (deleted excluded)", a.moneyIn.revenue, 10000);

// TEST 7: project performance net
console.log("TEST 7: project performance");
tx = [
  mkTx({ type: "income", amount: 10000, category: "Revenue", project_id: "proj-1" }),
  mkTx({ type: "expense", amount: 6000, category: "Cloud", project_id: "proj-1" }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Proj Revenue", a.projectPerformance.find(p => p.projectId === "proj-1")?.revenue ?? 0, 10000);
check("Proj Expenses", a.projectPerformance.find(p => p.projectId === "proj-1")?.expenses ?? 0, 6000);
check("Proj Net", a.projectPerformance.find(p => p.projectId === "proj-1")?.netResult ?? 0, 4000);

// TEST 8: project with no transactions → empty but present
console.log("TEST 8: empty project");
const emptyProj: Project = { id: "proj-2", organization_id: "org-1", name: "Empty", emoji: "📦", color: "#fff", is_active: true, is_archived: false };
const projects2 = [...projects, emptyProj];
a = FinancialEngine.calculateAnalytics(tx, projects2, profiles, "all");
const empty = a.projectPerformance.find(p => p.projectId === "proj-2");
check("Empty proj revenue", empty?.revenue ?? 0, 0);
check("Empty proj expenses", empty?.expenses ?? 0, 0);

// TEST 9: founder funding attribution
console.log("TEST 9: founder funding attribution");
tx = [
  mkTx({ type: "funding", amount: 5000, category: "Founder Funding", paid_by: "founder-a" }),
  mkTx({ type: "funding", amount: 3000, category: "Founder Funding", paid_by: "founder-b" }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Founder A funding", a.founderContributions.find(c => c.profileId === "founder-a")?.amount ?? 0, 5000);
check("Founder B funding", a.founderContributions.find(c => c.profileId === "founder-b")?.amount ?? 0, 3000);
check("Total funding", a.moneyIn.founderFunding, 8000);

// TEST 10: founder compensation classification (case-insensitive, keyword)
console.log("TEST 10: compensation classification");
tx = [
  mkTx({ type: "expense", amount: 30000, category: "Founder Salary" }),
  mkTx({ type: "expense", amount: 1000, category: "Cloud Infrastructure" }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Compensation (Founder Salary)", a.moneyOut.founderCompensation, 30000);
check("Operating (excludes comp)", a.moneyOut.operatingExpenses, 1000);

// case-insensitive and variant matching
tx = [
  mkTx({ type: "expense", amount: 500, category: "founder salary" }),
  mkTx({ type: "expense", amount: 600, category: "Salary Draw" }),
  mkTx({ type: "expense", amount: 700, category: "Withdrawal" }),
  mkTx({ type: "expense", amount: 800, category: "compensation" }),
  mkTx({ type: "expense", amount: 900, category: "stipend" }),
];
a = FinancialEngine.calculateAnalytics(tx, projects, profiles, "all");
check("Compensation (variants)", a.moneyOut.founderCompensation, 3500);
check("Operating (variants → 0)", a.moneyOut.operatingExpenses, 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
