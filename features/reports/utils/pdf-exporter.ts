import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { Transaction, Project, Profile, DashboardMetrics, FounderSettlementSummary } from "@/types";
import { getStableReference } from "./csv-exporter";

export async function exportFinancialPDFReport(
  metrics: DashboardMetrics,
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[],
  orgName: string = "Organization",
  currencySymbol: string = "$"
) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([600, 800]);
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

  // Header Banner
  page.drawRectangle({
    x: 0,
    y: height - 100,
    width: width,
    height: 100,
    color: rgb(0.05, 0.08, 0.15),
  });

  page.drawText("FOUNDRY LEDGER", {
    x: 40,
    y: height - 50,
    size: 22,
    font: fontBold,
    color: rgb(0.23, 0.51, 0.96),
  });

  page.drawText(`${orgName} • Investor Financial Statement - ${new Date().toLocaleDateString()}`, {
    x: 40,
    y: height - 75,
    size: 11,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.9),
  });

  // Summary Metrics Box
  let yPos = height - 140;

  page.drawText("Executive Financial Overview", {
    x: 40,
    y: yPos,
    size: 14,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  yPos -= 30;

  const metricsData = [
    { label: "Venture Position (Net)", value: `${currencySymbol}${metrics.availableCash.toLocaleString()}` },
    { label: "Total Revenue", value: `${currencySymbol}${metrics.totalIncome.toLocaleString()}` },
    { label: "Total Operating Expense", value: `${currencySymbol}${metrics.totalExpense.toLocaleString()}` },
    { label: "Total Founder Funding", value: `${currencySymbol}${metrics.totalFunding.toLocaleString()}` },
    { label: "Pending Splits Owed", value: `${currencySymbol}${metrics.pendingSplitTotal.toLocaleString()}` },
    { label: "Expenses, Last 30 Days", value: `${currencySymbol}${metrics.monthlyBurnRate.toLocaleString()}` },
  ];

  metricsData.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? 40 : 310;
    const y = yPos - row * 30;

    page.drawText(`${m.label}:`, {
      x,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.4, 0.4, 0.4),
    });

    page.drawText(m.value, {
      x: x + 130,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    });
  });

  yPos -= 110;

  // Recent Ledger Entries Header
  page.drawText("Recent Financial Transactions", {
    x: 40,
    y: yPos,
    size: 14,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  yPos -= 25;

  // Table Headers
  page.drawRectangle({
    x: 40,
    y: yPos - 5,
    width: 520,
    height: 20,
    color: rgb(0.93, 0.95, 0.98),
  });

  page.drawText("Ref#", { x: 45, y: yPos, size: 9, font: fontBold });
  page.drawText("Type", { x: 120, y: yPos, size: 9, font: fontBold });
  page.drawText("Description", { x: 175, y: yPos, size: 9, font: fontBold });
  page.drawText("Project", { x: 340, y: yPos, size: 9, font: fontBold });
  page.drawText("Paid By", { x: 430, y: yPos, size: 9, font: fontBold });
  page.drawText("Amount", { x: 500, y: yPos, size: 9, font: fontBold });

  yPos -= 20;

  // Rows
  transactions.slice(0, 15).forEach((t) => {
    if (yPos < 50) return;

    const ref = getStableReference(t);
    const desc = t.description ? (t.description.length > 24 ? t.description.slice(0, 21) + "..." : t.description) : t.category;
    const projName = t.project_id ? (projectMap.get(t.project_id) || "Gen") : "Gen";
    const payerName = profileMap.get(t.paid_by) || "Self";

    page.drawText(ref, { x: 45, y: yPos, size: 8, font: fontRegular });
    page.drawText(t.type.toUpperCase(), { x: 120, y: yPos, size: 8, font: fontBold });
    page.drawText(desc, { x: 175, y: yPos, size: 8, font: fontRegular });
    page.drawText(projName, { x: 340, y: yPos, size: 8, font: fontRegular });
    page.drawText(payerName, { x: 430, y: yPos, size: 8, font: fontRegular });
    page.drawText(`${currencySymbol}${t.amount.toLocaleString()}`, { x: 500, y: yPos, size: 8, font: fontBold });

    yPos -= 18;
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Foundry_Financial_Statement_${orgName}_${new Date().toISOString().slice(0, 10)}.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportFounderSettlementsPDF(
  summaries: FounderSettlementSummary[],
  orgName: string = "Organization",
  currencySymbol: string = "$"
) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([600, 700]);
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Header Banner
  page.drawRectangle({
    x: 0,
    y: height - 90,
    width: width,
    height: 90,
    color: rgb(0.08, 0.12, 0.22),
  });

  page.drawText("FOUNDER SETTLEMENT STATEMENT", {
    x: 40,
    y: height - 45,
    size: 18,
    font: fontBold,
    color: rgb(0.96, 0.62, 0.05),
  });

  page.drawText(`${orgName} • Pairwise Co-founder Net Debt Reconciliation - ${new Date().toLocaleDateString()}`, {
    x: 40,
    y: height - 68,
    size: 10,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.9),
  });

  let yPos = height - 130;

  // Table Headers
  page.drawRectangle({
    x: 40,
    y: yPos - 5,
    width: 520,
    height: 22,
    color: rgb(0.93, 0.95, 0.98),
  });

  page.drawText("Co-Founder Name", { x: 45, y: yPos, size: 9, font: fontBold });
  page.drawText(`Total Out-of-Pocket (${currencySymbol})`, { x: 180, y: yPos, size: 9, font: fontBold });
  page.drawText(`Fair Share (${currencySymbol})`, { x: 310, y: yPos, size: 9, font: fontBold });
  page.drawText(`Net Settlement (${currencySymbol})`, { x: 410, y: yPos, size: 9, font: fontBold });
  page.drawText("Status", { x: 500, y: yPos, size: 9, font: fontBold });

  yPos -= 25;

  summaries.forEach((s) => {
    const statusText = s.status === "creditor" ? "Receives" : s.status === "debtor" ? "Pays" : "Settled";
    const statusColor = s.status === "creditor" ? rgb(0.02, 0.59, 0.41) : s.status === "debtor" ? rgb(0.88, 0.11, 0.28) : rgb(0.3, 0.3, 0.3);

    page.drawText(s.profileName, { x: 45, y: yPos, size: 10, font: fontBold });
    page.drawText(`${currencySymbol}${s.totalPaid.toLocaleString()}`, { x: 180, y: yPos, size: 10, font: fontRegular });
    page.drawText(`${currencySymbol}${s.fairShare.toLocaleString()}`, { x: 310, y: yPos, size: 10, font: fontRegular });
    page.drawText(`${currencySymbol}${Math.abs(s.netSettlement).toLocaleString()}`, { x: 410, y: yPos, size: 10, font: fontBold, color: statusColor });
    page.drawText(statusText, { x: 500, y: yPos, size: 10, font: fontBold, color: statusColor });

    yPos -= 25;
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Foundry_Founder_Settlements_${orgName}_${new Date().toISOString().slice(0, 10)}.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
