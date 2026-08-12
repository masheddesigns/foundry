"use client";

import { useState } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { ZohoExportModal } from "@/features/reports/components/zoho-export-modal";
import { exportTransactionsToCSV, exportFounderSettlementsToCSV } from "@/features/reports/utils/csv-exporter";
import { exportTransactionsToExcel } from "@/features/reports/utils/excel-exporter";
import { exportFinancialPDFReport, exportFounderSettlementsPDF } from "@/features/reports/utils/pdf-exporter";
import { OrgRole, Profile, AnalyticsCategoryBreakdown, AnalyticsProjectPerformance, AnalyticsFounderContribution, AnalyticsTimeSeriesPoint } from "@/types";
import { FinancialEngine } from "@/lib/financial-engine";
import { useOrg } from "@/components/org-context";
import {
  useTransactions,
  useProjects,
  useOrgMembers,
  membersToProfiles,
  useAccountMappings,
  useExportBatches,
  useRecordExportBatch,
  useCurrentUser,
  useSettlements,
} from "@/features/shared/hooks/use-org-data";
import { BarChart3, Download, FileSpreadsheet, FileText, CheckCircle2, Handshake, Clock, Eye, ShieldAlert } from "lucide-react";
import Link from "next/link";

export default function ReportsPage() {
  const { currentOrg } = useOrg();
  const orgName = currentOrg?.name || "Organization";
  const currency = currentOrg?.currency || "INR";
  const currencySymbol =
    currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : currency === "INR" ? "₹" : currency;

  const { data: members = [] } = useOrgMembers();
  const { data: current } = useCurrentUser();
  const { data: transactions = [] } = useTransactions();
  const { data: settlementRecords = [] } = useSettlements();
  const { data: projects = [] } = useProjects();
  const { data: mappings = [] } = useAccountMappings();
  const { data: exportBatches = [] } = useExportBatches();
  const recordExportBatch = useRecordExportBatch();

  const currentProfile = current?.profile ?? null;
  const currentMember = members.find(
    (m) =>
      m.user_id === currentProfile?.id ||
      (m.user_email && currentProfile?.email && m.user_email.toLowerCase() === currentProfile.email.toLowerCase())
  );
  const currentMemberRole: OrgRole = currentMember?.role || "member";
  const isViewer = currentMemberRole === "viewer";

  const profiles: Profile[] = membersToProfiles(members);
  const metrics = FinancialEngine.calculateMetrics(transactions, currentProfile?.id || "", settlementRecords);
  const settlements = FinancialEngine.calculateFounderSettlementSummaries(transactions, profiles);

  const [activeTab, setActiveTab] = useState<"overview" | "exports" | "settlements">("overview");
  const [timePeriod, setTimePeriod] = useState<"30d" | "3m" | "6m" | "12m" | "all">("all");
  const [isZohoModalOpen, setIsZohoModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleExportStandardCSV = async () => {
    if (isViewer) return;
    setIsExporting("csv");
    exportTransactionsToCSV(transactions, projects, profiles, mappings, "standard", orgName, currency);
    await recordExportBatch.mutateAsync({ export_type: "standard_csv", record_count: transactions.length, total_amount: metrics.totalExpense });
    setIsExporting(null);
    showSuccess("Standard CSV exported successfully!");
  };

  const handleExportExcel = async () => {
    if (isViewer) return;
    setIsExporting("excel");
    exportTransactionsToExcel(transactions, projects, profiles, metrics, settlements, mappings, orgName, currency);
    await recordExportBatch.mutateAsync({ export_type: "excel", record_count: transactions.length, total_amount: metrics.totalExpense });
    setIsExporting(null);
    showSuccess("7-Tab Excel workbook exported!");
  };

  const handleExportPDF = async () => {
    if (isViewer) return;
    setIsExporting("pdf");
    await exportFinancialPDFReport(metrics, transactions, projects, profiles, orgName, currencySymbol);
    await recordExportBatch.mutateAsync({ export_type: "pdf", record_count: transactions.length, total_amount: metrics.totalExpense });
    setIsExporting(null);
    showSuccess("Investor Financial Statement PDF exported!");
  };

  const handleExportSettlementsCSV = async () => {
    if (isViewer) return;
    setIsExporting("set_csv");
    exportFounderSettlementsToCSV(settlements, orgName, currency);
    await recordExportBatch.mutateAsync({ export_type: "founder_settlements", record_count: settlements.length, total_amount: metrics.pendingSplitTotal });
    setIsExporting(null);
    showSuccess("Founder Settlement CSV exported!");
  };

  const handleExportSettlementsPDF = async () => {
    if (isViewer) return;
    setIsExporting("set_pdf");
    await exportFounderSettlementsPDF(settlements, orgName, currencySymbol);
    await recordExportBatch.mutateAsync({ export_type: "founder_settlements", record_count: settlements.length, total_amount: metrics.pendingSplitTotal });
    setIsExporting(null);
    showSuccess("Founder Settlement PDF Statement generated!");
  };

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16" suppressHydrationWarning>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" /> Reports & Financial Exports
          </h2>
          <p className="text-xs text-muted-foreground">Export for Zoho Books, co-founder debt splits & investor statements for {orgName}</p>
        </div>
      </div>

      {isViewer && (
        <div className="rounded-2xl bg-amber-500/10 p-3.5 border border-amber-500/20 text-xs font-semibold text-amber-600 dark:text-amber-300 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" /> Viewer Role Notice: Financial downloads and exports are restricted for viewer accounts.
        </div>
      )}

      {successMsg && (
        <div className="rounded-2xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="h-4 w-4" /> {successMsg}
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x">
        {[
          { id: "overview", label: "Financial Overview", icon: BarChart3 },
          { id: "exports", label: "Zoho & Accounting Exports", icon: FileSpreadsheet },
          { id: "settlements", label: "Founder Settlements", icon: Handshake },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB (RC10 Financial Analytics & Reporting) */}
      {activeTab === "overview" && (() => {
        const analytics = FinancialEngine.calculateAnalytics(transactions, projects, profiles, timePeriod);
        const { moneyIn, moneyOut, categoryBreakdown, projectPerformance, founderContributions, timeSeries } = analytics;

        const maxMonthlyVal = Math.max(1, ...timeSeries.map((t) => Math.max(t.revenue, t.expenses, t.funding)));

        return (
          <div className="space-y-6 animate-fade-in">
            {/* Header & Period Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-muted p-3 rounded-2xl border border-border">
              <div>
                <h3 className="text-sm font-bold text-foreground">Venture Financial Analytics</h3>
                <p className="text-[11px] text-muted-foreground">Excludes personal transactions and settlement transfers</p>
              </div>

              {/* Time Period Selector */}
              <div className="flex items-center gap-1 overflow-x-auto max-w-full no-scrollbar touch-pan-x bg-surface rounded-xl p-1 border border-border">
                {[
                  { id: "30d", label: "30 Days" },
                  { id: "3m", label: "3 Months" },
                  { id: "6m", label: "6 Months" },
                  { id: "12m", label: "12 Months" },
                  { id: "all", label: "All Time" },
                ].map((period) => (
                  <button
                    key={period.id}
                    onClick={() => setTimePeriod(period.id as any)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
                      timePeriod === period.id
                        ? "bg-primary text-primary-foreground shadow"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {period.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Key Position Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="glass-card rounded-2xl p-4 border border-border min-w-0">
                <div className="text-[11px] text-muted-foreground font-semibold uppercase">Venture Position</div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold text-foreground font-numeric truncate">{formatCurrency(metrics.availableCash, currency)}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">Revenue + Funding − Expenses</div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-border min-w-0">
                <div className="text-[11px] text-muted-foreground font-semibold uppercase">Last 30 Days</div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 font-numeric truncate">{formatCurrency(metrics.monthlyBurnRate, currency)}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">Venture Expenses</div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-border min-w-0">
                <div className="text-[11px] text-muted-foreground font-semibold uppercase">Venture Revenue</div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-numeric truncate">{formatCurrency(moneyIn.revenue, currency)}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">Customer Earnings</div>
              </div>
              <div className="glass-card rounded-2xl p-4 border border-border min-w-0">
                <div className="text-[11px] text-muted-foreground font-semibold uppercase">Founder Funding</div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold text-purple-600 dark:text-purple-400 font-numeric truncate">{formatCurrency(moneyIn.founderFunding, currency)}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">Capital Contributions</div>
              </div>
            </div>

            {/* SECTION 1: MONEY IN & SECTION 2: MONEY OUT */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* SECTION 1: MONEY IN */}
              <div className="glass-card rounded-2xl p-5 border border-emerald-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">SECTION 1: MONEY IN</h3>
                  <span className="text-xs font-numeric font-extrabold text-emerald-600 dark:text-emerald-400">
                    Total {formatCurrency(moneyIn.total, currency)}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-surface-muted border border-border">
                    <div>
                      <div className="font-bold text-foreground">Revenue</div>
                      <div className="text-[10px] text-muted-foreground">Money earned by the venture from customers</div>
                    </div>
                    <span className="font-numeric font-extrabold text-emerald-600 dark:text-emerald-400">{formatCurrency(moneyIn.revenue, currency)}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-surface-muted border border-border">
                    <div>
                      <div className="font-bold text-foreground">Founder Funding</div>
                      <div className="text-[10px] text-muted-foreground">Money founders put into the venture</div>
                    </div>
                    <span className="font-numeric font-extrabold text-purple-600 dark:text-purple-400">{formatCurrency(moneyIn.founderFunding, currency)}</span>
                  </div>
                </div>
              </div>

              {/* SECTION 2: MONEY OUT */}
              <div className="glass-card rounded-2xl p-5 border border-rose-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">SECTION 2: MONEY OUT</h3>
                  <span className="text-xs font-numeric font-extrabold text-rose-600 dark:text-rose-400">
                    Total {formatCurrency(moneyOut.total, currency)}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-surface-muted border border-border">
                    <div>
                      <div className="font-bold text-foreground">Operating Expenses</div>
                      <div className="text-[10px] text-muted-foreground">Cloud hosting, tools, and venture costs</div>
                    </div>
                    <span className="font-numeric font-extrabold text-rose-600 dark:text-rose-400">{formatCurrency(moneyOut.operatingExpenses, currency)}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-surface-muted border border-border">
                    <div>
                      <div className="font-bold text-foreground">Founder Payments</div>
                      <div className="text-[10px] text-muted-foreground">Expenses categorized as salary, draw, or compensation</div>
                    </div>
                    <span className="font-numeric font-extrabold text-purple-600 dark:text-purple-400">{formatCurrency(moneyOut.founderCompensation, currency)}</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground italic px-1 pt-0.5">
                    Based on expense category keywords. Individual founder recipient tracking requires an explicit recipient schema (not yet available).
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 3: WHERE DID OUR MONEY GO? (Category Breakdown) */}
            <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
              <h3 className="text-sm font-bold text-foreground">SECTION 3: WHERE DID OUR MONEY GO?</h3>
              {categoryBreakdown.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground font-medium">
                  No venture operating expenses recorded yet for this period.
                </div>
              ) : (
                <div className="space-y-3">
                  {categoryBreakdown.map((cat: AnalyticsCategoryBreakdown) => (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">{cat.category}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-numeric font-extrabold text-foreground">{formatCurrency(cat.amount, currency)}</span>
                          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground border border-border">{cat.percentage}%</span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                        <div className="h-full bg-rose-500 rounded-full transition-all duration-500" style={{ width: `${Math.max(4, cat.percentage)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SECTION 4: HOW ARE OUR PROJECTS PERFORMING? */}
            <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
              <h3 className="text-sm font-bold text-foreground">SECTION 4: HOW ARE OUR PROJECTS PERFORMING?</h3>
              {projectPerformance.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground font-medium">
                  No active project data available yet.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {projectPerformance.map((p: AnalyticsProjectPerformance) => (
                    <div key={p.projectId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{p.emoji}</span>
                        <div>
                          <span className="font-bold text-foreground block truncate">{p.projectName}</span>
                          <span className="text-[11px] text-muted-foreground">
                            Revenue {formatCurrency(p.revenue, currency)} · Expenses {formatCurrency(p.expenses, currency)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`font-numeric font-extrabold text-sm ${p.netResult >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                          Net Result {p.netResult >= 0 ? "+" : ""}{formatCurrency(p.netResult, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SECTION 5: FOUNDER CONTRIBUTIONS */}
            <div className="glass-card rounded-2xl p-5 border border-purple-500/20 space-y-3">
              <h3 className="text-sm font-bold text-foreground">SECTION 5: FOUNDER CONTRIBUTIONS</h3>
              <p className="text-xs text-muted-foreground">Who put capital into the venture?</p>
              {founderContributions.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground font-medium">
                  No founder funding contributions recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {founderContributions.map((f: AnalyticsFounderContribution) => (
                    <div key={f.profileId} className="flex items-center justify-between p-3 rounded-xl bg-surface-muted border border-border text-xs">
                      <div>
                        <span className="font-bold text-foreground block">{f.profileName}</span>
                        <span className="text-[10px] text-muted-foreground">{f.percentage}% of total funding</span>
                      </div>
                      <span className="font-numeric font-extrabold text-purple-600 dark:text-purple-400 text-sm">
                        {formatCurrency(f.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SECTION 6: VENTURE MONEY OVER TIME */}
            <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">SECTION 6: VENTURE MONEY OVER TIME</h3>
                  <p className="text-xs text-muted-foreground">Monthly breakdown of Revenue, Operating Expenses, and Founder Funding</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block" /> Revenue</span>
                  <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block" /> Expenses</span>
                  <span className="flex items-center gap-1 text-purple-600 dark:text-purple-400"><span className="h-2.5 w-2.5 rounded-full bg-purple-500 inline-block" /> Funding</span>
                </div>
              </div>

              {timeSeries.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground font-medium">
                  No venture activity recorded yet for the selected period.
                </div>
              ) : (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {timeSeries.map((pt: AnalyticsTimeSeriesPoint) => (
                      <div key={pt.date} className="rounded-xl bg-surface-muted p-3 border border-border space-y-2 text-xs">
                        <div className="font-bold text-foreground border-b border-border pb-1">{pt.label}</div>
                        <div className="space-y-1 font-numeric">
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                            <span>Revenue</span>
                            <span className="font-bold">+{formatCurrency(pt.revenue, currency)}</span>
                          </div>
                          <div className="flex justify-between text-rose-600 dark:text-rose-400">
                            <span>Expenses</span>
                            <span className="font-bold">-{formatCurrency(pt.expenses, currency)}</span>
                          </div>
                          <div className="flex justify-between text-purple-600 dark:text-purple-400">
                            <span>Funding</span>
                            <span className="font-bold">+{formatCurrency(pt.funding, currency)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* EXPORTS TAB */}
      {activeTab === "exports" && (
        <div className="space-y-6 animate-fade-in">
          {/* Zoho Export Center Hero */}
          <div className="glass-card rounded-2xl p-6 border border-blue-500/30 space-y-4 bg-gradient-to-tr from-blue-500/5 to-transparent">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shrink-0">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Export for Zoho Books</h3>
                  <p className="text-xs text-muted-foreground">Pre-formatted accounting CSV with stable reference numbers & mapped accounts</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link href="/settings" className="rounded-xl bg-surface-muted px-3.5 py-2.5 text-xs font-semibold text-foreground border border-border hover:bg-surface transition-all">
                  Configure Mappings
                </Link>

                <button
                  onClick={() => setIsZohoModalOpen(true)}
                  disabled={isViewer}
                  className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-md hover:bg-blue-600 transition-all disabled:opacity-50"
                >
                  <Eye className="h-4 w-4" /> Preview & Export CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="rounded-xl bg-surface p-3 border border-border min-w-0">
                <span className="text-muted-foreground">Ready Transactions:</span>
                <div className="font-extrabold text-foreground text-sm mt-0.5">{transactions.length} Records</div>
              </div>
              <div className="rounded-xl bg-surface p-3 border border-border min-w-0">
                <span className="text-muted-foreground">Category Mappings:</span>
                <div className="font-extrabold text-primary text-sm mt-0.5">{mappings.length} Configured</div>
              </div>
              <div className="rounded-xl bg-surface p-3 border border-border min-w-0">
                <span className="text-muted-foreground">Reference Scheme:</span>
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 font-mono break-all">FDY-EXP-XXXXXX</div>
              </div>
            </div>
          </div>

          {/* Export Options Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Standard Ledger CSV */}
            <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-foreground border border-border">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Standard Ledger CSV</h3>
                  <p className="text-xs text-muted-foreground">Raw accounting records</p>
                </div>
              </div>

              <button
                onClick={handleExportStandardCSV}
                disabled={isViewer || isExporting !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-muted py-2.5 text-xs font-bold text-foreground border border-border hover:bg-surface transition-all disabled:opacity-50"
              >
                <Download className="h-4 w-4" /> Download Raw CSV
              </button>
            </div>

            {/* Multi-Tab Excel */}
            <div className="glass-card rounded-2xl p-5 border border-emerald-500/30 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Excel Workbook (.xlsx)</h3>
                  <p className="text-xs text-muted-foreground">7 multi-tab worksheets</p>
                </div>
              </div>

              <button
                onClick={handleExportExcel}
                disabled={isViewer || isExporting !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-500 transition-all disabled:opacity-50"
              >
                <Download className="h-4 w-4" /> Download Excel (7 Sheets)
              </button>
            </div>

            {/* Investor PDF */}
            <div className="glass-card rounded-2xl p-5 border border-purple-500/30 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-accent border border-purple-500/20">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Investor PDF Statement</h3>
                  <p className="text-xs text-muted-foreground">Printable financial report</p>
                </div>
              </div>

              <button
                onClick={handleExportPDF}
                disabled={isViewer || isExporting !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-foreground shadow hover:bg-indigo-600 transition-all disabled:opacity-50"
              >
                <Download className="h-4 w-4" /> Download PDF
              </button>
            </div>
          </div>

          {/* Export Batches History Table */}
          <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
            <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-primary" /> Recent Export Batches Log ({exportBatches.length})
            </h3>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-3 font-bold">Export Type</th>
                    <th className="p-3 font-bold hidden sm:table-cell">Records</th>
                    <th className="p-3 font-bold hidden md:table-cell">Total Amount</th>
                    <th className="p-3 font-bold">Exported By</th>
                    <th className="p-3 font-bold hidden sm:table-cell">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {exportBatches.map((b) => (
                    <tr key={b.id} className="text-foreground">
                      <td className="p-3 font-bold uppercase text-primary">{b.export_type.replace("_", " ")}</td>
                      <td className="p-3 font-bold font-numeric hidden sm:table-cell">{b.record_count} entries</td>
                      <td className="p-3 font-bold font-numeric hidden md:table-cell">{formatCurrency(b.total_amount, currency)}</td>
                      <td className="p-3">{b.downloaded_by_name || "Team Member"}</td>
                      <td className="p-3 text-muted-foreground hidden sm:table-cell">{formatDate(b.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SETTLEMENTS TAB */}
      {activeTab === "settlements" && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-amber-500/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Handshake className="h-5 w-5 text-amber-500" /> Founder Settlement Summary
                </h3>
                <p className="text-xs text-muted-foreground">Equal-share reconciliation of who paid versus an even split of all venture expenses</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleExportSettlementsCSV}
                  disabled={isViewer}
                  className="flex items-center gap-1.5 rounded-xl bg-surface-muted px-3.5 py-2 text-xs font-bold text-foreground border border-border hover:bg-surface transition-all disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> CSV Report
                </button>
                <button
                  onClick={handleExportSettlementsPDF}
                  disabled={isViewer}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-black shadow hover:bg-amber-400 transition-all disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> PDF Statement
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {settlements.map((s) => (
                <div key={s.profileId} className="flex items-center justify-between gap-3 rounded-xl bg-surface p-4 border border-border text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-foreground text-sm truncate">{s.profileName}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      Paid: {formatCurrency(s.totalPaid, currency)} • Equal Fair Share: {formatCurrency(s.fairShare, currency)}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className={`font-extrabold font-numeric text-sm ${
                      s.status === "creditor" ? "text-emerald-600 dark:text-emerald-400" : s.status === "debtor" ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    }`}>
                      {formatCurrency(Math.abs(s.netSettlement), currency)}
                    </div>
                    <div className={`text-[10px] font-bold uppercase ${
                      s.status === "creditor" ? "text-emerald-600 dark:text-emerald-400" : s.status === "debtor" ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    }`}>
                      {s.status === "creditor" ? "Receives (Creditor)" : s.status === "debtor" ? "Pays (Debtor)" : "Settled"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Settlement Audit History & Reversal Table */}
          <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" /> Settlement Audit Trail ({settlementRecords.length})
              </h3>
              <p className="text-xs text-muted-foreground">Immutable log of co-founder settlements and reversals</p>
            </div>

            {settlementRecords.length === 0 ? (
              <div className="rounded-xl bg-surface p-6 text-center text-xs text-muted-foreground border border-border">
                No settlements recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted text-muted-foreground border-b border-border">
                    <tr>
                      <th className="p-3 font-bold">Date</th>
                      <th className="p-3 font-bold">Payer</th>
                      <th className="p-3 font-bold">Payee</th>
                      <th className="p-3 font-bold">Amount</th>
                      <th className="p-3 font-bold">Method</th>
                      <th className="p-3 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {settlementRecords.map((st) => (
                      <tr key={st.id} className="text-foreground">
                        <td className="p-3 font-numeric">{formatDate(st.marked_at)}</td>
                        <td className="p-3 font-medium">{st.payer_name || "Co-founder"}</td>
                        <td className="p-3 font-medium">{st.payee_name || "Co-founder"}</td>
                        <td className="p-3 font-numeric font-bold">{formatCurrency(st.amount, currency)}</td>
                        <td className="p-3 uppercase font-mono text-[11px]">{st.method}</td>
                        <td className="p-3">
                          {st.reversed_at ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 border border-rose-500/20" title={st.reversal_note || "Reversed"}>
                              Reversed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              Confirmed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Zoho Export Preview Modal */}
      <ZohoExportModal
        isOpen={isZohoModalOpen}
        onClose={() => setIsZohoModalOpen(false)}
        onExportSuccess={() => showSuccess("Zoho Books CSV exported successfully!")}
      />
    </div>
  );
}
