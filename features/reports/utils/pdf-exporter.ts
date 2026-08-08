import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { Transaction, Project, Profile, DashboardMetrics } from "@/types";

export async function exportFinancialPDFReport(
  metrics: DashboardMetrics,
  transactions: Transaction[],
  projects: Project[],
  profiles: Profile[]
) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([600, 800]);
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

  // Header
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

  page.drawText(`Financial Statement - Generated ${new Date().toLocaleDateString()}`, {
    x: 40,
    y: height - 75,
    size: 11,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.9),
  });

  // Summary Metrics Box
  let yPos = height - 140;

  page.drawText("Executive Financial Summary", {
    x: 40,
    y: yPos,
    size: 14,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  yPos -= 30;

  const metricsData = [
    { label: "Available Cash", value: `$${metrics.availableCash.toLocaleString()}` },
    { label: "Total Income", value: `$${metrics.totalIncome.toLocaleString()}` },
    { label: "Total Expense", value: `$${metrics.totalExpense.toLocaleString()}` },
    { label: "Total Funding", value: `$${metrics.totalFunding.toLocaleString()}` },
    { label: "Pending Splits Owed", value: `$${metrics.pendingSplitTotal.toLocaleString()}` },
    { label: "Monthly Burn Rate", value: `$${metrics.monthlyBurnRate.toLocaleString()}/mo` },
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
      x: x + 120,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    });
  });

  yPos -= 110;

  // Recent Transactions Header
  page.drawText("Recent Ledger Transactions", {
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

  page.drawText("Date", { x: 45, y: yPos, size: 9, font: fontBold });
  page.drawText("Type", { x: 110, y: yPos, size: 9, font: fontBold });
  page.drawText("Description", { x: 175, y: yPos, size: 9, font: fontBold });
  page.drawText("Project", { x: 340, y: yPos, size: 9, font: fontBold });
  page.drawText("Paid By", { x: 430, y: yPos, size: 9, font: fontBold });
  page.drawText("Amount", { x: 500, y: yPos, size: 9, font: fontBold });

  yPos -= 20;

  // Transaction Rows
  transactions.slice(0, 15).forEach((t) => {
    if (yPos < 50) return;

    const desc = t.description ? (t.description.length > 25 ? t.description.slice(0, 22) + "..." : t.description) : t.category;
    const projName = t.project_id ? (projectMap.get(t.project_id) || "Gen") : "Gen";
    const payerName = profileMap.get(t.paid_by) || "Self";

    page.drawText(new Date(t.transaction_date).toLocaleDateString(), { x: 45, y: yPos, size: 8, font: fontRegular });
    page.drawText(t.type.toUpperCase(), { x: 110, y: yPos, size: 8, font: fontBold });
    page.drawText(desc, { x: 175, y: yPos, size: 8, font: fontRegular });
    page.drawText(projName, { x: 340, y: yPos, size: 8, font: fontRegular });
    page.drawText(payerName, { x: 430, y: yPos, size: 8, font: fontRegular });
    page.drawText(`$${t.amount.toLocaleString()}`, { x: 500, y: yPos, size: 8, font: fontBold });

    yPos -= 18;
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Foundry_Financial_Statement_${new Date().toISOString().slice(0, 10)}.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
