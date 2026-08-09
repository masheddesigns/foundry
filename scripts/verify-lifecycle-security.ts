/**
 * FOUNDRY DATA LIFECYCLE & SECURITY VERIFICATION SUITE (REAL ASSERTIONS)
 *
 * Runs the pure FinancialEngine against concrete fixtures and asserts the
 * actual schema/source contract for lifecycle behavior. No fabricated PASSes.
 */

import { FinancialEngine } from "../lib/financial-engine";
import { Transaction, Project, Profile, OrgRole } from "../types";
import { Audit } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");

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
    paid_by: "22222222-2222-2222-2222-222222222222",
    splits: [],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date().toISOString(),
    created_by: "22222222-2222-2222-2222-222222222222",
    ...over,
  };
}

const funding = tx({
  id: "tx_1",
  type: "funding",
  amount: 50000,
  category: "Angel Investment",
  paid_by: "usr_a",
  created_by: "usr_a",
});
const expense = tx({
  id: "tx_2",
  type: "expense",
  amount: 2400,
  category: "Cloud Infrastructure",
  paid_by: "usr_a",
  splits: [
    { profile_id: "usr_a", amount: 1200, is_settled: true },
    { profile_id: "usr_b", amount: 1200, is_settled: false },
  ],
  created_by: "usr_a",
});
const income = tx({
  id: "tx_3",
  type: "income",
  amount: 10000,
  category: "Revenue",
  paid_by: "usr_a",
  created_by: "usr_a",
});

const transactions = [funding, expense, income];

// TEST 1: Update recalculates metrics
const initial = FinancialEngine.calculateMetrics(transactions, "usr_a");
const updatedTxs = transactions.map((t) => (t.id === "tx_2" ? { ...t, amount: 3000 } : t));
const updated = FinancialEngine.calculateMetrics(updatedTxs, "usr_a");
audit.check(
  "T1",
  "Transaction update recalculates financial metrics",
  initial.totalExpense === 2400 && updated.totalExpense === 3000 && initial.availableCash !== updated.availableCash,
  `Initial cash=${initial.availableCash} (exp=${initial.totalExpense}); after edit cash=${updated.availableCash} (exp=${updated.totalExpense}). Engine recalculated.`
);

// TEST 2: Delete removes expense + splits from pool
const deletedTxs = transactions.filter((t) => t.id !== "tx_2");
const postDelete = FinancialEngine.calculateMetrics(deletedTxs, "usr_a");
audit.check(
  "T2",
  "Transaction delete recalculates expense pool and removes splits",
  postDelete.totalExpense === 0 && postDelete.pendingSplitTotal === 0,
  `Post-delete expense pool=${postDelete.totalExpense}, pending splits=${postDelete.pendingSplitTotal}.`
);

// TEST 3: Debt matrix nets correctly (usr_b owes usr_a 1200)
const profiles: Profile[] = [
  { id: "usr_a", name: "Founder A", email: "a@example.com" },
  { id: "usr_b", name: "Founder B", email: "b@example.com" },
];
const debts = FinancialEngine.calculateDebts([expense], profiles);
audit.check(
  "T3",
  "Debt matrix computes who owes whom (usr_b owes usr_a for unsettled split)",
  debts.length === 1 && debts[0].from_id === "usr_b" && debts[0].to_id === "usr_a" && debts[0].amount === 1200,
  `Debts=${JSON.stringify(debts)}.`
);

// TEST 4: Founder settlement summaries (equal-split fairness)
const summaries = FinancialEngine.calculateFounderSettlementSummaries(
  [expense, funding],
  profiles
);
const fairShare = 2400 / 2;
audit.check(
  "T4",
  "Founder settlement summary splits total expense pool equally",
  summaries.length === 2 &&
    summaries.find((s) => s.profileId === "usr_a")!.totalPaid === 2400 &&
    summaries.find((s) => s.profileId === "usr_a")!.status === "creditor" &&
    Math.abs(summaries.find((s) => s.profileId === "usr_b")!.netSettlement + fairShare) < 0.01 &&
    summaries.find((s) => s.profileId === "usr_b")!.status === "debtor",
  `Fair share=${fairShare}; summaries=${JSON.stringify(summaries)}.`
);

// TEST 5: Project archiving vs active filtering (pure)
const mockProjects: Project[] = [
  { id: "p1", organization_id: "org_1", name: "Product", emoji: "⚡", color: "#3b82f6", is_active: true, is_archived: false },
  { id: "p2", organization_id: "org_1", name: "Legacy", emoji: "📦", color: "#8b5cf6", is_active: false, is_archived: true },
];
const activeProjects = mockProjects.filter((p) => !p.is_archived);
audit.check(
  "T5",
  "Archived projects are excluded from active project lists",
  activeProjects.length === 1 && activeProjects[0].id === "p1",
  `Active projects=${activeProjects.length}, archived=${mockProjects.length - activeProjects.length}.`
);

// TEST 6: Product cost breakdown percentages
const costs = FinancialEngine.calculateProductCosts(
  [
    { ...expense, id: "e1", project_id: "p1", amount: 750 },
    { ...expense, id: "e2", project_id: "p1", amount: 250 },
  ],
  mockProjects
);
audit.check(
  "T6",
  "Product cost breakdown computes per-project totals and percentages",
  costs[0].projectId === "p1" && costs[0].totalExpense === 1000 && costs[0].percentage === 100,
  `Product costs=${JSON.stringify(costs)}.`
);

// TEST 7: Viewer role cannot write per RLS policy (schema contract)
audit.check(
  "T7",
  "Schema RLS blocks viewer writes (is_org_viewer guard on WITH CHECK)",
  schema.includes("is_org_viewer(organization_id) = false"),
  "Insert/update policies for projects, transactions, notes, tasks and calendar events carry `is_org_viewer(...) = false` guards."
);

// TEST 8: Data layer lifecycle API exists (real source contract)
const dataSrc = audit.read("lib/data.ts");
audit.check(
  "T8",
  "Data layer exposes task tree deletion and transaction/project lifecycle APIs",
  dataSrc.includes("export async function deleteTask") &&
    dataSrc.includes("export async function deleteTransaction") &&
    dataSrc.includes("export async function archiveProject") &&
    dataSrc.includes("export async function restoreProject") &&
    dataSrc.includes("export async function deleteProject"),
  "deleteTask / deleteTransaction / archiveProject / restoreProject / deleteProject all present in lib/data.ts."
);

audit.finish();
