import * as XLSX from "xlsx";
import { Transaction, Project, Profile, AccountMapping, FounderSettlementSummary } from "@/types";

export function getStableReference(tx: Transaction): string {
  const shortId = tx.id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  switch (tx.type) {
    case "expense":
      return `FDY-EXP-${shortId}`;
    case "income":
      return `FDY-INC-${shortId}`;
    case "funding":
      return `FDY-FND-${shortId}`;
    case "transfer":
      return `FDY-TRN-${shortId}`;
  }
}

export function exportTransactionsToCSV(
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[],
  mappings: AccountMapping[] = [],
  formatType: "standard" | "zoho" = "standard",
  orgName: string = "Organization",
  currency: string = "USD"
) {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));
  const categoryMappingMap = new Map(mappings.map((m) => [m.category, m.zoho_account]));
  const paymentMappingMap = new Map(mappings.map((m) => [m.payment_method || "card", m.zoho_payment_account || "Corporate Account"]));

  let rows: Record<string, any>[] = [];

  if (formatType === "zoho") {
    // Zoho Books Compatible Accounting CSV Schema
    rows = transactions.map((t) => {
      let expenseAccount = categoryMappingMap.get(t.category) || t.category;
      if (t.type === "funding") {
        expenseAccount = categoryMappingMap.get(t.category) || "Owner Contribution / Equity";
      }

      const paidThrough = paymentMappingMap.get(t.payment_method) || `${profileMap.get(t.paid_by) || "Primary Founder"} (${t.payment_method})`;

      return {
        "Organization Name": orgName,
        Date: new Date(t.transaction_date).toISOString().slice(0, 10),
        "Expense Account": expenseAccount,
        "Paid Through": paidThrough,
        Amount: t.amount,
        Currency: t.currency || currency,
        "Vendor / Paid By": profileMap.get(t.paid_by) || "Founder",
        Description: t.description || t.category,
        "Reference#": getStableReference(t),
        "Project Name": t.project_id ? projectMap.get(t.project_id) || "General" : "General Org",
        "Transaction Type": t.type.toUpperCase(),
        "Foundry Category": t.category,
        "Sync Status": t.sync_state,
      };
    });
  } else {
    // Standard Accounting CSV
    rows = transactions.map((t) => ({
      ID: t.id,
      "Reference#": getStableReference(t),
      Date: new Date(t.transaction_date).toLocaleDateString(),
      Type: t.type.toUpperCase(),
      Amount: t.amount,
      Currency: t.currency || currency,
      Category: t.category,
      "Zoho Account": categoryMappingMap.get(t.category) || t.category,
      Description: t.description || "",
      Project: t.project_id ? projectMap.get(t.project_id) || "General" : "General Org",
      "Paid By": profileMap.get(t.paid_by) || "N/A",
      "Payment Method": t.payment_method,
      "Sync State": t.sync_state,
      "Splits Count": t.splits ? t.splits.length : 0,
    }));
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csvOutput = XLSX.utils.sheet_to_csv(worksheet);

  const fileNamePrefix = formatType === "zoho" ? `Foundry_ZohoBooks_${orgName}` : `Foundry_Ledger_${orgName}`;
  const blob = new Blob([csvOutput], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${fileNamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportFounderSettlementsToCSV(
  summaries: FounderSettlementSummary[],
  orgName: string = "Organization",
  currency: string = "USD"
) {
  const rows = summaries.map((s) => ({
    "Organization": orgName,
    "Co-Founder Name": s.profileName,
    [`Total Expenses Paid (${currency})`]: s.totalPaid,
    [`Equal Fair Share (${currency})`]: s.fairShare,
    [`Net Settlement (${currency})`]: Math.abs(s.netSettlement),
    "Settlement Status": s.status === "creditor" ? "Receives (Creditor)" : s.status === "debtor" ? "Pays (Debtor)" : "Settled",
    "Generated Date": new Date().toLocaleDateString(),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csvOutput = XLSX.utils.sheet_to_csv(worksheet);

  const blob = new Blob([csvOutput], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Foundry_Founder_Settlements_${orgName}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
