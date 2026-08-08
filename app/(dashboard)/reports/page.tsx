"use client";

import { useDashboardData } from "@/features/dashboard/hooks/use-dashboard-data";
import { exportTransactionsToCSV } from "@/features/reports/utils/csv-exporter";
import { exportTransactionsToExcel } from "@/features/reports/utils/excel-exporter";
import { exportFinancialPDFReport } from "@/features/reports/utils/pdf-exporter";
import { formatCurrency } from "@/lib/utils";
import { BarChart3, Download, FileSpreadsheet, FileText, Flame, TrendingUp, TrendingDown, Landmark, Building2 } from "lucide-react";

export default function ReportsPage() {
  const { data, isLoading } = useDashboardData();

  if (isLoading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  const { metrics, recentTransactions, projects, profiles } = data;
  const allTransactions = recentTransactions;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-400" /> Monthly Financial Reports & Accounting Exports
          </h2>
          <p className="text-xs text-slate-400">Statement summary, burn rate calculation, & Zoho Books CSV sync</p>
        </div>
      </div>

      {/* This Month Performance */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            This Month Performance
          </span>
          <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-400 border border-blue-500/20">
            {new Date().toLocaleString("default", { month: "long", year: "numeric" })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Income */}
          <div className="rounded-xl bg-emerald-950/20 p-3.5 border border-emerald-500/20">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <TrendingUp className="h-4 w-4" /> Income
            </div>
            <div className="mt-2 text-xl font-bold text-white font-mono">
              {formatCurrency(metrics.totalIncome)}
            </div>
          </div>

          {/* Expense */}
          <div className="rounded-xl bg-rose-950/20 p-3.5 border border-rose-500/20">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
              <TrendingDown className="h-4 w-4" /> Expense
            </div>
            <div className="mt-2 text-xl font-bold text-white font-mono">
              {formatCurrency(metrics.totalExpense)}
            </div>
          </div>

          {/* Funding */}
          <div className="rounded-xl bg-blue-950/20 p-3.5 border border-blue-500/20">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-400">
              <Landmark className="h-4 w-4" /> Funding
            </div>
            <div className="mt-2 text-xl font-bold text-white font-mono">
              {formatCurrency(metrics.totalFunding)}
            </div>
          </div>

          {/* Burn Rate */}
          <div className="rounded-xl bg-amber-950/20 p-3.5 border border-amber-500/20">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Flame className="h-4 w-4" /> Monthly Burn Rate
            </div>
            <div className="mt-2 text-xl font-bold text-white font-mono">
              {formatCurrency(metrics.monthlyBurnRate)}/mo
            </div>
          </div>
        </div>
      </div>

      {/* Export Section */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Download className="h-4 w-4 text-blue-400" /> Export Accounting Files
        </h3>
        <p className="text-xs text-slate-400">
          Export normalized ledger statements ready for internal review or Zoho Books import.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Zoho Books CSV Export */}
          <button
            onClick={() => exportTransactionsToCSV(allTransactions, projects, profiles, "zoho")}
            className="flex items-center justify-between rounded-xl bg-slate-900/90 p-4 border border-blue-500/30 hover:border-blue-500 hover:bg-blue-950/20 transition-all text-left group"
          >
            <div>
              <div className="text-sm font-bold text-blue-400 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-400" /> Zoho Books CSV
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Formatted for Zoho Books Expense import</p>
            </div>
          </button>

          {/* Standard CSV Export */}
          <button
            onClick={() => exportTransactionsToCSV(allTransactions, projects, profiles, "standard")}
            className="flex items-center justify-between rounded-xl bg-slate-900/90 p-4 border border-white/10 hover:border-emerald-500/40 hover:bg-emerald-950/10 transition-all text-left group"
          >
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" /> Standard CSV
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Raw audit table for Sheets</p>
            </div>
          </button>

          {/* Excel Export */}
          <button
            onClick={() => exportTransactionsToExcel(allTransactions, projects, profiles)}
            className="flex items-center justify-between rounded-xl bg-slate-900/90 p-4 border border-white/10 hover:border-blue-500/40 hover:bg-blue-950/10 transition-all text-left group"
          >
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-blue-400" /> Excel (.xlsx)
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Workbook with project tabs</p>
            </div>
          </button>

          {/* PDF Export */}
          <button
            onClick={() => exportFinancialPDFReport(metrics, allTransactions, projects, profiles)}
            className="flex items-center justify-between rounded-xl bg-slate-900/90 p-4 border border-white/10 hover:border-rose-500/40 hover:bg-rose-950/10 transition-all text-left group"
          >
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="h-4 w-4 text-rose-400" /> PDF Report
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Formal PDF financial statement</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
