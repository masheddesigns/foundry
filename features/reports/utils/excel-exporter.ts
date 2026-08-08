import * as XLSX from "xlsx";
import { Transaction, Project, Profile } from "@/types";

export function exportTransactionsToExcel(
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[]
) {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

  // Sheet 1: Transactions Audit Ledger
  const txRows = transactions.map((t) => ({
    Date: new Date(t.transaction_date).toLocaleDateString(),
    Type: t.type.toUpperCase(),
    Amount: t.amount,
    Currency: t.currency,
    Category: t.category,
    Description: t.description || "",
    Project: t.project_id ? projectMap.get(t.project_id) || "N/A" : "General",
    "Paid By": profileMap.get(t.paid_by) || "N/A",
    "Sync State": t.sync_state,
    "Splits Count": t.splits ? t.splits.length : 0,
  }));
  const txSheet = XLSX.utils.json_to_sheet(txRows);

  // Sheet 2: Project Costs Summary
  const projectCosts: Record<string, number> = {};
  transactions.forEach((t) => {
    if (t.type === "expense" && t.project_id) {
      const name = projectMap.get(t.project_id) || "Other";
      projectCosts[name] = (projectCosts[name] || 0) + t.amount;
    }
  });

  const projRows = Object.entries(projectCosts).map(([name, cost]) => ({
    "Project Name": name,
    "Total Expense ($)": cost,
  }));
  const projSheet = XLSX.utils.json_to_sheet(projRows);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, txSheet, "Ledger Transactions");
  XLSX.utils.book_append_sheet(workbook, projSheet, "Project Costs");

  XLSX.writeFile(workbook, `Foundry_Financial_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
