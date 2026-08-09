import * as XLSX from "xlsx";
import { Transaction, Project, Profile, AccountMapping, FounderSettlementSummary, DashboardMetrics } from "@/types";
import { getStableReference } from "./csv-exporter";

export function exportTransactionsToExcel(
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[],
  metrics: DashboardMetrics,
  settlements: FounderSettlementSummary[],
  mappings: AccountMapping[] = [],
  orgName: string = "Organization",
  currency: string = "USD"
) {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));
  const categoryMappingMap = new Map(mappings.map((m) => [m.category, m.zoho_account]));

  const workbook = XLSX.utils.book_new();

  // Sheet 1: Executive Summary
  const summaryRows = [
    { Metric: "Organization Name", Value: orgName },
    { Metric: "Report Generated Date", Value: new Date().toLocaleDateString() },
    { Metric: "Available Cash Treasury (" + currency + ")", Value: metrics.availableCash },
    { Metric: "Total Funding (" + currency + ")", Value: metrics.totalFunding },
    { Metric: "Total Revenue / Income (" + currency + ")", Value: metrics.totalIncome },
    { Metric: "Total Operating Expenses (" + currency + ")", Value: metrics.totalExpense },
    { Metric: "Pending Splits Owed (" + currency + ")", Value: metrics.pendingSplitTotal },
    { Metric: "Monthly Burn Rate (" + currency + "/mo)", Value: metrics.monthlyBurnRate },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Executive Summary");

  // Sheet 2: All Ledger Entries
  const allTxRows = transactions.map((t) => ({
    "Reference#": getStableReference(t),
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Type: t.type.toUpperCase(),
    Amount: t.amount,
    Currency: t.currency || "USD",
    Category: t.category,
    "Zoho Account": categoryMappingMap.get(t.category) || t.category,
    Description: t.description || "",
    Project: t.project_id ? projectMap.get(t.project_id) || "General" : "General Org",
    "Paid By": profileMap.get(t.paid_by) || "N/A",
    "Payment Method": t.payment_method,
    "Sync State": t.sync_state,
  }));
  const allTxSheet = XLSX.utils.json_to_sheet(allTxRows);
  XLSX.utils.book_append_sheet(workbook, allTxSheet, "All Ledger Entries");

  // Sheet 3: Expenses
  const expenses = transactions.filter((t) => t.type === "expense");
  const expRows = expenses.map((t) => ({
    "Reference#": getStableReference(t),
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Amount: t.amount,
    Category: t.category,
    "Zoho Account": categoryMappingMap.get(t.category) || t.category,
    Description: t.description || "",
    Project: t.project_id ? projectMap.get(t.project_id) || "General" : "General Org",
    "Paid By": profileMap.get(t.paid_by) || "N/A",
  }));
  const expSheet = XLSX.utils.json_to_sheet(expRows);
  XLSX.utils.book_append_sheet(workbook, expSheet, "Expenses");

  // Sheet 4: Income & Revenue
  const income = transactions.filter((t) => t.type === "income");
  const incRows = income.map((t) => ({
    "Reference#": getStableReference(t),
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Amount: t.amount,
    Category: t.category,
    Description: t.description || "",
    Project: t.project_id ? projectMap.get(t.project_id) || "General" : "General Org",
  }));
  const incSheet = XLSX.utils.json_to_sheet(incRows);
  XLSX.utils.book_append_sheet(workbook, incSheet, "Income & Revenue");

  // Sheet 5: Founder Funding
  const funding = transactions.filter((t) => t.type === "funding");
  const fndRows = funding.map((t) => ({
    "Reference#": getStableReference(t),
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Amount: t.amount,
    Category: t.category,
    Description: t.description || "",
    "Provided By": profileMap.get(t.paid_by) || "Founder",
  }));
  const fndSheet = XLSX.utils.json_to_sheet(fndRows);
  XLSX.utils.book_append_sheet(workbook, fndSheet, "Founder Funding");

  // Sheet 6: Transfers (Internal Account Movements)
  const transfers = transactions.filter((t) => t.type === "transfer");
  const trnRows = transfers.map((t) => ({
    "Reference#": getStableReference(t),
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Amount: t.amount,
    Category: t.category,
    Description: t.description || "",
    "Transfer Method": t.payment_method,
    "Initiated By": profileMap.get(t.paid_by) || "Founder",
  }));
  const trnSheet = XLSX.utils.json_to_sheet(trnRows);
  XLSX.utils.book_append_sheet(workbook, trnSheet, "Transfers");

  // Sheet 7: Founder Monthly Settlements
  const setRows = settlements.map((s) => ({
    "Co-Founder": s.profileName,
    [`Total Expenses Paid (${currency})`]: s.totalPaid,
    [`Equal Fair Share (${currency})`]: s.fairShare,
    [`Net Settlement (${currency})`]: Math.abs(s.netSettlement),
    Status: s.status === "creditor" ? "Receives (Creditor)" : s.status === "debtor" ? "Pays (Debtor)" : "Settled",
  }));
  const setSheet = XLSX.utils.json_to_sheet(setRows);
  XLSX.utils.book_append_sheet(workbook, setSheet, "Founder Settlements");

  XLSX.writeFile(workbook, `Foundry_Financial_Workbook_${orgName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
