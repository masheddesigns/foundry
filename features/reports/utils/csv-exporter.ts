import * as XLSX from "xlsx";
import { Transaction, Project, Profile } from "@/types";

export function exportTransactionsToCSV(
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[],
  formatType: "standard" | "zoho" = "standard"
) {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

  let rows: Record<string, any>[] = [];

  if (formatType === "zoho") {
    // Zoho Books Compatible Expense CSV Schema
    rows = transactions.map((t) => ({
      Date: new Date(t.transaction_date).toISOString().slice(0, 10),
      "Expense Account": t.category,
      "Paid Through": `${profileMap.get(t.paid_by) || "Primary Founder"} (${t.payment_method})`,
      Amount: t.amount,
      Currency: t.currency,
      "Vendor / Paid By": profileMap.get(t.paid_by) || "Self",
      Description: t.description || t.category,
      "Reference#": t.id,
      "Project Name": t.project_id ? projectMap.get(t.project_id) || "General" : "General",
      "Sync Status": t.sync_state,
    }));
  } else {
    // Standard Accounting CSV
    rows = transactions.map((t) => ({
      ID: t.id,
      Date: new Date(t.transaction_date).toLocaleDateString(),
      Type: t.type.toUpperCase(),
      Amount: t.amount,
      Currency: t.currency,
      Category: t.category,
      Description: t.description || "",
      Project: t.project_id ? projectMap.get(t.project_id) || "N/A" : "General",
      "Paid By": profileMap.get(t.paid_by) || "N/A",
      "Payment Method": t.payment_method,
      "Sync State": t.sync_state,
      "Splits Count": t.splits ? t.splits.length : 0,
    }));
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csvOutput = XLSX.utils.sheet_to_csv(worksheet);

  const fileNamePrefix = formatType === "zoho" ? "Foundry_ZohoBooks_Export" : "Foundry_Ledger_Export";
  const blob = new Blob([csvOutput], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${fileNamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
