"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Transaction, TransactionType } from "@/types";
import { DollarSign, Search, Filter, Trash2, CheckCircle2, Clock, WifiOff, FileText } from "lucide-react";

export default function TransactionsPage() {
  const [filterType, setFilterType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const transactions: Transaction[] = MockStore.getTransactions();

  const filtered = transactions.filter((t) => {
    const matchesType = filterType === "all" || t.type === filterType;
    const matchesSearch =
      t.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesType && matchesSearch;
  });

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this transaction?")) {
      MockStore.deleteTransaction(id);
      window.location.reload();
    }
  };

  const renderTypeBadge = (type: TransactionType) => {
    switch (type) {
      case "expense":
        return <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 border border-rose-500/20">Expense</span>;
      case "income":
        return <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Income</span>;
      case "funding":
        return <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary border border-blue-500/20">Funding</span>;
      case "transfer":
        return <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400 border border-sky-500/20">Transfer</span>;
    }
  };

  const renderSyncBadge = (syncState: string) => {
    switch (syncState) {
      case "synced":
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" /> Synced
          </span>
        );
      case "pending_sync":
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
            <Clock className="h-3 w-3 animate-spin" /> Pending Sync
          </span>
        );
      case "offline":
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
            <WifiOff className="h-3 w-3" /> Saved Offline
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Transaction Ledger</h2>
          <p className="text-xs text-muted-foreground">Complete record of expenses, funding, and revenue</p>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by category, vendor, description..."
            className="w-full rounded-xl bg-surface border border-border py-2.5 pl-10 pr-4 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl bg-surface-muted p-1 border border-border">
          {["all", "expense", "income", "funding", "transfer"].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition-all whitespace-nowrap ${
                filterType === t
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Transactions List */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No transactions match the selected filter.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((tx) => (
              <div key={tx.id} className="py-3.5 flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {tx.description || tx.category}
                    </span>
                    {renderTypeBadge(tx.type)}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{formatDate(tx.transaction_date)}</span>
                    <span>•</span>
                    <span>Paid by {tx.paid_by === "usr_1" ? "Alex Founder" : "Sam Partner"}</span>
                    <span>•</span>
                    {renderSyncBadge(tx.sync_state)}
                  </div>

                  {tx.splits && tx.splits.length > 0 && (
                    <div className="text-[11px] text-muted-foreground font-medium pt-0.5">
                      Split ({tx.splits.length} members): {formatCurrency(tx.splits[0].amount)} each
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className={`text-sm font-extrabold font-numeric ${
                    tx.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                  }`}>
                    {tx.type === "expense" ? "-" : "+"}{formatCurrency(tx.amount)}
                  </div>

                  <button
                    onClick={() => handleDelete(tx.id)}
                    className="rounded-lg p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    title="Delete transaction"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
