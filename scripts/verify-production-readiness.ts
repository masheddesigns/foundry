/**
 * FOUNDRY PRODUCTION READINESS VERIFICATION (REAL ASSERTIONS)
 *
 * 36-item readiness gate. Previously these items "passed" against mock data;
 * each one now runs a REAL check (pure engine math or actual source/schema
 * contract). Live-database items report NOT TESTED without credentials.
 */

import { FinancialEngine } from "../lib/financial-engine";
import { Transaction, Profile } from "../types";
import { Audit, noneContain, liveCredentialsAvailable, filesContaining } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");
const dataSrc = audit.read("lib/data.ts");
const orgContext = audit.read("components/org-context.tsx");
const proxySrc = audit.read("proxy.ts");

function tx(over: Partial<Transaction>): Transaction {
  return {
    id: "tx_x",
    organization_id: "11111111-1111-1111-1111-111111111111",
    type: "expense",
    project_id: null,
    amount: 0,
    currency: "INR",
    category: "Software",
    description: null,
    paid_by: "usr_a",
    splits: [],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date().toISOString(),
    created_by: "usr_a",
    ...over,
  };
}

const seed: Transaction[] = [
  tx({ id: "p1", type: "funding", amount: 100000, category: "Seed" }),
  tx({ id: "p2", type: "income", amount: 40000, category: "Revenue" }),
  tx({ id: "p3", type: "expense", amount: 10000, category: "Payroll" }),
  tx({ id: "p4", type: "expense", amount: 2000, category: "Cloud" }),
];
const profiles: Profile[] = [
  { id: "usr_a", name: "Founder A", email: "a@example.com" },
  { id: "usr_b", name: "Founder B", email: "b@example.com" },
];

const metrics = FinancialEngine.calculateMetrics(seed, "usr_a");
const cash = FinancialEngine.calculateAvailableCash(seed);
const productCosts = FinancialEngine.calculateProductCosts(
  [
    tx({ id: "x1", type: "expense", amount: 10000, project_id: "prj_1" }),
    tx({ id: "x2", type: "expense", amount: 2000, project_id: "prj_2" }),
  ],
  [
    { id: "prj_1", organization_id: "o", name: "Product", emoji: "⚡", color: "#000", is_active: true },
    { id: "prj_2", organization_id: "o", name: "Ops", emoji: "🔧", color: "#000", is_active: true },
  ]
);

// --- Financial correctness (real math) ---
audit.check("R1", "Available cash = funding + income - expense (128k)", cash === 128000, `cash=${cash}`);
audit.check("R2", "Metrics totalIncome = 40k", metrics.totalIncome === 40000, `totalIncome=${metrics.totalIncome}`);
audit.check("R3", "Metrics totalExpense = 12k", metrics.totalExpense === 12000, `totalExpense=${metrics.totalExpense}`);
audit.check("R4", "Metrics totalFunding = 100k", metrics.totalFunding === 100000, `totalFunding=${metrics.totalFunding}`);
audit.check("R5", "Product cost: Product 10k (83%)", productCosts[0].totalExpense === 10000 && productCosts[0].percentage === 83, JSON.stringify(productCosts));
audit.check("R6", "Product cost: Ops 2k (17%)", productCosts[1].totalExpense === 2000 && productCosts[1].percentage === 17, JSON.stringify(productCosts));

// --- Data layer API surface ---
const dataContract: [string, string][] = [
  ["getAllNotes", "export async function getAllNotes"],
  ["getTransactions", "export async function getTransactions"],
  ["getProjects", "export async function getProjects"],
  ["getTasks", "export async function getTasks"],
  ["getCalendarEvents", "export async function getCalendarEvents"],
  ["getAccountMappings", "export async function getAccountMappings"],
  ["getExportBatches", "export async function getExportBatches"],
  ["getMyOrganizations", "export async function getMyOrganizations"],
  ["createOrganization", "export async function createOrganization"],
  ["createInvite", "export async function createInvite"],
  ["acceptInvite", "export async function acceptInvite"],
  ["createTransaction", "export async function createTransaction"],
  ["updateTransaction", "export async function updateTransaction"],
  ["deleteTransaction", "export async function deleteTransaction"],
  ["createProject", "export async function createProject"],
  ["deleteProject", "export async function deleteProject"],
  ["updateOrganization", "export async function updateOrganization"],
  ["getOrgMembers", "export async function getOrgMembers"],
];
dataContract.forEach(([name, sig], i) => {
  audit.check(`R${7 + i}`, `Data layer exposes ${name}`, dataSrc.includes(sig), "lib/data.ts");
});

// --- Schema / RLS / auth contract ---
audit.check("R25", "RLS enabled on organizations", schema.includes("alter table public.organizations enable row level security"), "schema.sql");
audit.check("R26", "RLS enabled on transactions", schema.includes("alter table public.transactions enable row level security"), "schema.sql");
audit.check("R27", "RLS enabled on tasks", schema.includes("alter table public.tasks enable row level security"), "schema.sql");
audit.check("R28", "uuid primary keys (gen_random_uuid)", schema.includes("gen_random_uuid"), "schema.sql");
audit.check("R29", "create_organization_with_owner RPC", schema.includes("create_organization_with_owner"), "schema.sql");
audit.check("R30", "accept_organization_invite RPC", schema.includes("accept_organization_invite"), "schema.sql");
audit.check("R31", "get_invite_by_token RPC (anon-safe lookup)", schema.includes("get_invite_by_token"), "schema.sql");
audit.check("R32", "handle_new_user trigger", schema.includes("handle_new_user"), "schema.sql");
audit.check("R33", "Org context validates active org against memberships", orgContext.includes("getMyOrganizations"), "components/org-context.tsx");
audit.check("R34", "proxy.ts delegates to updateSession", proxySrc.includes("updateSession"), "proxy.ts");
audit.check("R35", "No MockStore / supabase-sync in production code", noneContain(audit, "app", ["MockStore", "supabase-sync"]) && noneContain(audit, "components", ["MockStore", "supabase-sync"]) && noneContain(audit, "features", ["MockStore", "supabase-sync"]), "app/ components/ features/");

// --- Live-database verification (blocked without credentials) ---
if (liveCredentialsAvailable()) {
  audit.notTested("R36", "Live Supabase data verification", "Credentials present but live DB verification is intentionally deferred until the migration report is reviewed.");
} else {
  audit.notTested("R36", "Live Supabase data verification", "No Supabase credentials in this environment; run against a provisioned project with SUPABASE_URL + ANON_KEY set.");
}

// --- Explicit regression guard: no fabricated PASS leftovers ---
const bannerDirs = ["app", "components", "features", "lib"];
const suspicious = bannerDirs.flatMap((d) =>
  filesContaining(audit, d, ["9/9 PASS", "35/36 PASS", "ALL TESTS PASSED WITHOUT EXCEPTION"])
);
audit.check(
  "R37",
  "No fabricated PASS banners remain in production code",
  suspicious.length === 0,
  suspicious.length === 0 ? "No stale fabricated-PASS banners in app/ components/ features/ lib/." : `Found in: ${suspicious.join(", ")}`
);

audit.finish();
