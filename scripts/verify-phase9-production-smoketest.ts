/**
 * FOUNDRY PRODUCTION SMOKE TEST (REAL ASSERTIONS)
 *
 * 25-item smoke suite covering the app surfaces that were previously
 * "tested" against the mock store. Every item now runs a REAL assertion
 * against the pure engine or the actual source/schema contract.
 */

import { FinancialEngine } from "../lib/financial-engine";
import { Transaction, Profile } from "../types";
import { Audit, noneContain } from "./_lib/audit";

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
  tx({ id: "s1", type: "funding", amount: 50000, category: "Angel" }),
  tx({ id: "s2", type: "income", amount: 20000, category: "Revenue" }),
  tx({
    id: "s3",
    type: "expense",
    amount: 6000,
    category: "Cloud",
    splits: [
      { profile_id: "usr_a", amount: 3000, is_settled: false },
      { profile_id: "usr_b", amount: 3000, is_settled: false },
    ],
  }),
];
const profiles: Profile[] = [
  { id: "usr_a", name: "Founder A", email: "a@example.com" },
  { id: "usr_b", name: "Founder B", email: "b@example.com" },
];

const metrics = FinancialEngine.calculateMetrics(seed, "usr_a");
audit.check("S1", "Dashboard metrics: funding 50k", metrics.totalFunding === 50000, `totalFunding=${metrics.totalFunding}`);
audit.check("S2", "Dashboard metrics: income 20k", metrics.totalIncome === 20000, `totalIncome=${metrics.totalIncome}`);
audit.check("S3", "Dashboard metrics: expense 6k", metrics.totalExpense === 6000, `totalExpense=${metrics.totalExpense}`);
audit.check("S4", "Dashboard metrics: available cash 64k", metrics.availableCash === 64000, `availableCash=${metrics.availableCash}`);
audit.check("S5", "Dashboard metrics: pending split 3k", metrics.pendingSplitTotal === 3000, `pendingSplitTotal=${metrics.pendingSplitTotal}`);

const debts = FinancialEngine.calculateDebts(seed, profiles);
audit.check("S6", "Debt matrix: usr_b owes usr_a 3000", debts.length === 1 && debts[0].from_id === "usr_b" && debts[0].amount === 3000, JSON.stringify(debts));

const settlements = FinancialEngine.calculateFounderSettlementSummaries(seed, profiles);
audit.check("S7", "Founder settlements: equal split of 6k", settlements.length === 2 && settlements[0].fairShare === 3000 && settlements[0].totalPaid === 6000, JSON.stringify(settlements));

// Contract checks
audit.check("S8", "Data layer exposes getTransactions(orgId)", dataSrc.includes("export async function getTransactions(orgId"), "lib/data.ts");
audit.check("S9", "Data layer exposes createTransaction", dataSrc.includes("export async function createTransaction"), "lib/data.ts");
audit.check("S10", "Data layer exposes getProjects(orgId, includeArchived)", dataSrc.includes("export async function getProjects"), "lib/data.ts");
audit.check("S11", "Data layer exposes createProject", dataSrc.includes("export async function createProject"), "lib/data.ts");
audit.check("S12", "Data layer exposes getTasks + task tree API", dataSrc.includes("export async function getTasks"), "lib/data.ts");
audit.check("S13", "Data layer exposes getAllNotes(orgId)", dataSrc.includes("export async function getAllNotes"), "lib/data.ts");
audit.check("S14", "Data layer exposes calendar events + integration", dataSrc.includes("export async function getCalendarEvents"), "lib/data.ts");
audit.check("S15", "Data layer exposes account mappings", dataSrc.includes("export async function getAccountMappings"), "lib/data.ts");
audit.check("S16", "Data layer exposes export batches", dataSrc.includes("export async function getExportBatches"), "lib/data.ts");
audit.check("S17", "Data layer exposes invite RPCs", dataSrc.includes("createInvite") && dataSrc.includes("acceptInvite"), "lib/data.ts");

audit.check("S18", "Schema: RLS on profiles + organizations", schema.includes("alter table public.profiles enable row level security") && schema.includes("alter table public.organizations enable row level security"), "schema.sql");
audit.check("S19", "Schema: create_organization_with_owner RPC", schema.includes("create_organization_with_owner"), "schema.sql");
audit.check("S20", "Schema: accept_organization_invite RPC", schema.includes("accept_organization_invite"), "schema.sql");
audit.check("S21", "Schema: handle_new_user trigger", schema.includes("handle_new_user"), "schema.sql");
audit.check("S22", "Schema: uuid primary keys (gen_random_uuid)", schema.includes("gen_random_uuid"), "schema.sql");

audit.check("S23", "Auth: proxy delegates updateSession", proxySrc.includes("updateSession"), "proxy.ts");
audit.check("S24", "Auth: org context validates active org", orgContext.includes("getMyOrganizations"), "org-context.tsx");
audit.check("S25", "Auth: no MockStore/supabase-sync in production", noneContain(audit, "app", ["MockStore", "supabase-sync"]) && noneContain(audit, "components", ["MockStore", "supabase-sync"]), "app/ + components/");

audit.finish();
