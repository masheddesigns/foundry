"use client";

import { useState } from "react";
import { useTransactions } from "@/features/transactions/hooks/use-transactions";
import { useProjects } from "@/features/projects/hooks/use-projects";
import { MockStore } from "@/lib/mock-store";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Profile, SyncState } from "@/types";
import { Search, Trash2, FileText, Users, CreditCard, CheckCircle2, Clock, WifiOff, AlertTriangle } from "lucide-react";

export default function TransactionsPage() {
  const { transactions, deleteTransaction } = useTransactions();
  const { projects } = useProjects();
  const profiles: Profile[] = MockStore.getProfiles();

  const [activeType, setActiveType] = useState<string>("all");
  const [search, setSearch] = useState<string>("");

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const profileMap = new Map(profiles.map((pr) => [pr.id, pr]));

  const filteredTransactions = transactions.filter((t) => {
    const matchesType = activeType === "all" || t.type === activeType;
    const matchesSearch =
      search === "" ||
      t.category.toLowerCase().includes(search.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(search.toLowerCase()));
    return matchesType && matchesSearch;
  });

  // Sync state badge helper
  const renderSyncBadge = (syncState: SyncState) => {
    switch (syncState) {
      case "synced":
        return (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" /> Synced
          </span>
        );
      case "pending_sync":
        return (
          <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3 animate-spin" /> Pending Sync
          </span>
        );
      case "offline":
        return (
          <span className="flex items-center gap-1 rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-300 border border-purple-500/20">
            <WifiOff className="h-3 w-3" /> Offline Entry
          </span>
        );
      case "sync_failed":
        return (
          <span className="flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-400 border border-rose-500/20">
            <AlertTriangle className="h-3 w-3" /> Sync Failed
          </span>
        );
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-blue-400" /> Transactions & Audit Ledger
          </h2>
          <p className="text-xs text-slate-400">Normalized ledger with explicit sync status</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by description or category..."
            className="w-full rounded-2xl bg-slate-900/90 border border-white/10 py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Type pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {["all", "expense", "income", "funding", "transfer"].map((t) => (
            <button
              key={t}
              onClick={() => setActiveType(t)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition-all whitespace-nowrap ${
                activeType === t
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-white/5"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Transactions List */}
      <div className="glass-card rounded-2xl p-4 border border-white/10">
        {filteredTransactions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No transactions match your current filters.
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {filteredTransactions.map((t) => {
              const project = t.project_id ? projectMap.get(t.project_id) : null;
              const payer = profileMap.get(t.paid_by);

              return (
                <div key={t.id} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 text-lg">
                        {project ? project.emoji : "💼"}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                          {t.description || t.category}
                          {renderSyncBadge(t.sync_state)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-1">
                          <span className="rounded bg-white/5 px-1.5 py-0.5 font-semibold text-slate-300">
                            {t.category}
                          </span>
                          <span>•</span>
                          <span>{project ? project.name : "General"}</span>
                          <span>•</span>
                          <span>Paid by {payer?.name || "Self"}</span>
                          <span>•</span>
                          <span>{formatDate(t.transaction_date)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        className={`font-mono text-sm font-bold ${
                          t.type === "expense"
                            ? "text-rose-400"
                            : t.type === "income"
                            ? "text-emerald-400"
                            : "text-blue-400"
                        }`}
                      >
                        {t.type === "expense" ? "-" : "+"}
                        {formatCurrency(t.amount)}
                      </div>

                      <button
                        onClick={() => deleteTransaction(t.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
                        title="Delete entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Normalized Split or Receipt indicators */}
                  {(t.splits.length > 0 || t.receipt) && (
                    <div className="flex items-center gap-2 pl-9 text-[11px]">
                      {t.splits.length > 0 && (
                        <span className="flex items-center gap-1 rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-300 border border-purple-500/20">
                          <Users className="h-3 w-3" /> Split ({t.splits.length} members)
                        </span>
                      )}
                      {t.receipt && (
                        <a
                          href={t.receipt}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-blue-400 hover:underline"
                        >
                          <FileText className="h-3 w-3" /> Receipt
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
