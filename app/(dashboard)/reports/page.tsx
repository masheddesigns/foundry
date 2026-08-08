"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { exportTransactionsToCSV } from "@/features/reports/utils/csv-exporter";
import { exportTransactionsToExcel } from "@/features/reports/utils/excel-exporter";
import { exportFinancialPDFReport } from "@/features/reports/utils/pdf-exporter";
import { BarChart3, Download, FileSpreadsheet, FileText, CheckCircle2 } from "lucide-react";

export default function ReportsPage() {
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const transactions = MockStore.getTransactions();
  const projects = MockStore.getProjects();
  const profiles = MockStore.getProfiles();
  const metrics = MockStore.calculateMetrics();

  const handleExportCSV = () => {
    setIsExporting("csv");
    exportTransactionsToCSV(transactions, projects, profiles, "standard");
    setIsExporting(null);
    showSuccess("Standard CSV exported successfully!");
  };

  const handleExportZohoCSV = () => {
    setIsExporting("zoho");
    exportTransactionsToCSV(transactions, projects, profiles, "zoho");
    setIsExporting(null);
    showSuccess("Zoho Books Expense CSV exported!");
  };

  const handleExportExcel = () => {
    setIsExporting("excel");
    exportTransactionsToExcel(transactions, projects, profiles);
    setIsExporting(null);
    showSuccess("Multi-tab Excel workbook exported!");
  };

  const handleExportPDF = async () => {
    setIsExporting("pdf");
    await exportFinancialPDFReport(metrics, transactions, projects, profiles);
    setIsExporting(null);
    showSuccess("Investor Financial Statement PDF exported!");
  };

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" /> Reports & Financial Exports
          </h2>
          <p className="text-xs text-muted-foreground">Export complete general ledger data for accounting & investors</p>
        </div>
      </div>

      {successMsg && (
        <div className="rounded-2xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="h-4 w-4" /> {successMsg}
        </div>
      )}

      {/* Export Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Zoho Books Expense CSV */}
        <div className="glass-card rounded-2xl p-5 border border-primary/30 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-primary border border-blue-500/20">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Zoho Books Expense CSV</h3>
                <p className="text-xs text-muted-foreground">Pre-formatted for instant Zoho import</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Includes Date, Expense Account, Paid Through, Amount, Reference#, Description, and Product Name.
          </p>

          <button
            onClick={handleExportZohoCSV}
            disabled={isExporting !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
          >
            <Download className="h-4 w-4" /> Export Zoho CSV
          </button>
        </div>

        {/* Standard CSV Export */}
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-foreground border border-border">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Standard Ledger CSV</h3>
                <p className="text-xs text-muted-foreground">Raw transaction records export</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Export all transaction entries, category breakdown, paid-by profiles, and split breakdown.
          </p>

          <button
            onClick={handleExportCSV}
            disabled={isExporting !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-muted py-2.5 text-xs font-bold text-foreground border border-border hover:bg-surface transition-all"
          >
            <Download className="h-4 w-4" /> Export Raw CSV
          </button>
        </div>

        {/* Multi-Tab Excel Workbook */}
        <div className="glass-card rounded-2xl p-5 border border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Multi-Tab Excel (.xlsx)</h3>
                <p className="text-xs text-muted-foreground">SheetJS formatted financial sheets</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Includes separate tabs for All Transactions, Expense Splits, and Product Cost Summaries.
          </p>

          <button
            onClick={handleExportExcel}
            disabled={isExporting !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-500 transition-all"
          >
            <Download className="h-4 w-4" /> Export Excel Workbook
          </button>
        </div>

        {/* Investor PDF Statement */}
        <div className="glass-card rounded-2xl p-5 border border-purple-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-accent border border-purple-500/20">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Investor & Tax Statement PDF</h3>
                <p className="text-xs text-muted-foreground">Formally generated PDF report</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Generated with pdf-lib containing Treasury metrics, available cash, runway, and major expense log.
          </p>

          <button
            onClick={handleExportPDF}
            disabled={isExporting !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-foreground shadow hover:bg-indigo-600 transition-all"
          >
            <Download className="h-4 w-4" /> Export Investor PDF
          </button>
        </div>
      </div>
    </div>
  );
}
