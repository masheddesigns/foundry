"use client";

import { useState, useEffect } from "react";
import { exportTransactionsToCSV, getStableReference } from "@/features/reports/utils/csv-exporter";
import { useOrg } from "@/components/org-context";
import {
  useTransactions,
  useProjects,
  useOrgMembers,
  membersToProfiles,
  useAccountMappings,
  useRecordExportBatch,
} from "@/features/shared/hooks/use-org-data";
import { X, Download, FileSpreadsheet, AlertTriangle } from "lucide-react";

interface ZohoExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportSuccess: () => void;
}

export function ZohoExportModal({ isOpen, onClose, onExportSuccess }: ZohoExportModalProps) {
  const { currentOrg } = useOrg();
  const orgName = currentOrg?.name || "Organization";
  const currency = currentOrg?.currency || "INR";

  const { data: transactions = [] } = useTransactions();
  const { data: projects = [] } = useProjects();
  const { data: members = [] } = useOrgMembers();
  const { data: mappings = [] } = useAccountMappings();
  const recordExportBatch = useRecordExportBatch();

  const profiles = membersToProfiles(members);

  const [selectedTypes, setSelectedTypes] = useState<string[]>(["expense", "income", "funding"]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const categoryMappingMap = new Map(mappings.map((m) => [m.category, m.zoho_account]));

  const filtered = transactions.filter((t) => {
    const matchesType = selectedTypes.includes(t.type);
    const matchesProj = selectedProjectId === "all" || t.project_id === selectedProjectId;
    return matchesType && matchesProj;
  });

  const unmappedCount = filtered.filter((t) => t.type === "expense" && !categoryMappingMap.has(t.category)).length;
  const totalExportAmount = filtered.reduce((sum, t) => sum + t.amount, 0);

  const handleDownload = async () => {
    exportTransactionsToCSV(filtered, projects, profiles, mappings, "zoho", orgName, currency);
    await recordExportBatch.mutateAsync({ export_type: "zoho_csv", record_count: filtered.length, total_amount: totalExportAmount });
    onExportSuccess();
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-2xl rounded-t-3xl sm:rounded-3xl border border-border/80 dark:border-white/10 shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden cursor-default"
      >
        <div className="w-12 h-1.5 rounded-full bg-border/60 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 shrink-0 bg-surface/90 backdrop-blur-md">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" /> Zoho Books CSV Export Preview
          </h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
          {/* Validation Warning if unmapped */}
          {unmappedCount > 0 && (
            <div className="rounded-2xl bg-amber-500/10 p-3.5 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">{unmappedCount} transactions have unmapped categories.</span>
                <p className="mt-0.5">They will default to original Foundry category names in the CSV. You can configure exact Zoho Accounts in Settings → Integrations.</p>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-muted p-3.5 rounded-2xl border border-border">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Record Types</label>
              <div className="flex flex-wrap gap-2 pt-1">
                {["expense", "income", "funding", "transfer"].map((t) => {
                  const isChecked = selectedTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        if (isChecked) setSelectedTypes(selectedTypes.filter((st) => st !== t));
                        else setSelectedTypes([...selectedTypes, t]);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all border ${
                        isChecked
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-surface text-muted-foreground border-border"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Project Scope</label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="all">All Projects ({projects.length})</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="flex items-center justify-between bg-surface p-3.5 rounded-2xl border border-border text-xs">
            <div>
              <span className="text-muted-foreground">Total Records: </span>
              <span className="font-extrabold text-foreground">{filtered.length}</span>
            </div>
            <div>
              <span className="text-muted-foreground font-numeric">Export Amount: </span>
              <span className="font-extrabold text-primary font-numeric text-sm">
                {totalExportAmount.toLocaleString()} {currency}
              </span>
            </div>
          </div>

          {/* CSV Rows Table Preview */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">CSV Data Sample Preview</div>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-surface-muted text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-2 font-bold">Ref#</th>
                    <th className="p-2 font-bold">Date</th>
                    <th className="p-2 font-bold">Expense Account</th>
                    <th className="p-2 font-bold">Amount</th>
                    <th className="p-2 font-bold">Project</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {filtered.slice(0, 5).map((t) => (
                    <tr key={t.id} className="text-foreground">
                      <td className="p-2 font-mono font-bold">{getStableReference(t)}</td>
                      <td className="p-2">{new Date(t.transaction_date).toISOString().slice(0, 10)}</td>
                      <td className="p-2">{categoryMappingMap.get(t.category) || t.category}</td>
                      <td className="p-2 font-numeric font-bold">{t.amount.toLocaleString()} {currency}</td>
                      <td className="p-2">{t.project_id ? projects.find((p) => p.id === t.project_id)?.name : "General"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sticky Action Button Footer */}
        <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
          <button
            type="button"
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all"
          >
            <Download className="h-4 w-4" /> Download Zoho Books CSV ({filtered.length} Records)
          </button>
        </div>
      </div>
    </div>
  );
}
