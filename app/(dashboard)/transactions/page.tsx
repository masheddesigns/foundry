"use client";

import { useState } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Transaction, TransactionType } from "@/types";
import { QuickAddSheet } from "@/components/quick-add-sheet";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useOrg } from "@/components/org-context";
import {
  useTransactions,
  useDeleteTransaction,
  useOrgMembers,
  useCurrentUser,
  useSettlements,
  useProjects,
} from "@/features/shared/hooks/use-org-data";
import { SplitSettlements } from "@/features/finance/components/split-settlements";
import { SettleUpPanel } from "@/features/finance/components/settle-up-panel";
import { TransactionDetailModal } from "@/features/finance/components/transaction-detail-modal";
import { Search, Trash2, CheckCircle2, Clock, WifiOff, MoreVertical, Edit3, RefreshCw, DollarSign, Eye, Shield, Globe, Lock } from "lucide-react";

export default function TransactionsPage() {
  const { currentOrg } = useOrg();
  const [filterType, setFilterType] = useState<string>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "project" | "personal">("all");
  const [myRoleFilter, setMyRoleFilter] = useState<"all" | "paid_by_me" | "for_me" | "owed_to_me" | "i_owe">("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "settled" | "outstanding">("all");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "amount_desc" | "amount_asc">("date_desc");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);
  const [selectedDetailTx, setSelectedDetailTx] = useState<Transaction | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const { data: transactions = [], isLoading: transactionsLoading, isError: transactionsError, refetch: refetchTransactions } = useTransactions();
  const { data: members = [] } = useOrgMembers();
  const { data: current } = useCurrentUser();
  const { data: settlements = [], isError: settlementsError } = useSettlements();
  const { data: projects = [] } = useProjects();
  const deleteTransaction = useDeleteTransaction();

  const currentProfile = current?.profile ?? null;
  const currentUserId = currentProfile?.id ?? "";
  const currentMember = members.find(
    (m) =>
      m.user_id === currentUserId ||
      (m.user_email && currentProfile?.email && m.user_email.toLowerCase() === currentProfile.email.toLowerCase())
  );
  const currentUserRole = currentMember?.role || "member";
  const isViewer = currentUserRole === "viewer";
  const currency = currentOrg?.currency || "INR";

  const memberNameById = new Map(members.map((m) => [m.user_id, m.user_name || (m.user_email ? m.user_email.split("@")[0] : "Team Member")]));
  const projectNameById = new Map(projects.map((p) => [p.id, p.name]));

  const filtered = transactions.filter((t) => {
    const txScope = t.scope || (t.splits && t.splits.length > 0 ? "project" : "personal");
    if (scopeFilter !== "all" && txScope !== scopeFilter) return false;
    if (filterType !== "all" && t.type !== filterType) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchCat = t.category.toLowerCase().includes(q);
      const matchDesc = t.description ? t.description.toLowerCase().includes(q) : false;
      const matchPayer = (memberNameById.get(t.paid_by) || "").toLowerCase().includes(q);
      const matchProject = t.project_id ? (projectNameById.get(t.project_id) || "").toLowerCase().includes(q) : false;
      if (!matchCat && !matchDesc && !matchPayer && !matchProject) return false;
    }

    if (myRoleFilter !== "all" && currentUserId) {
      const isPaidByMe = t.paid_by === currentUserId;
      const mySplit = t.splits?.find((s) => s.profile_id === currentUserId);
      if (myRoleFilter === "paid_by_me" && !isPaidByMe) return false;
      if (myRoleFilter === "for_me" && !mySplit && !isPaidByMe) return false;

      const hasOthersOwingMe = isPaidByMe && t.splits && t.splits.some((s) => s.profile_id !== currentUserId && (!s.is_settled));
      if (myRoleFilter === "owed_to_me" && !hasOthersOwingMe) return false;

      const iOweOnTx = !isPaidByMe && mySplit && !mySplit.is_settled && (mySplit.amount > 0);
      if (myRoleFilter === "i_owe" && !iOweOnTx) return false;
    }

    if (projectFilter !== "all" && t.project_id !== projectFilter) return false;

    if (personFilter !== "all") {
      const isPaidByPerson = t.paid_by === personFilter;
      const isParticipant = t.splits?.some((s) => s.profile_id === personFilter);
      if (!isPaidByPerson && !isParticipant) return false;
    }

    if (statusFilter !== "all") {
      const hasSplits = t.splits && t.splits.length > 1;
      if (!hasSplits) {
        if (statusFilter === "outstanding") return false;
      } else {
        const allSettled = t.splits!.every((s) => s.profile_id === t.paid_by || s.is_settled || (s.outstanding ?? 0) <= 0);
        if (statusFilter === "settled" && !allSettled) return false;
        if (statusFilter === "outstanding" && allSettled) return false;
      }
    }

    return true;
  }).sort((a, b) => {
    if (sortBy === "date_desc") return new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime();
    if (sortBy === "date_asc") return new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime();
    if (sortBy === "amount_desc") return b.amount - a.amount;
    if (sortBy === "amount_asc") return a.amount - b.amount;
    return 0;
  });

  const handleConfirmDelete = async () => {
    if (isViewer || !deletingTransaction) return;
    await deleteTransaction.mutateAsync(deletingTransaction.id);
    setDeletingTransaction(null);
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

      {/* Global Balances & Settle Up */}
      {currentProfile && (
        <SettleUpPanel
          transactions={transactions}
          settlements={settlements}
          members={members}
          projects={projects}
          currentUserId={currentProfile.id}
          currency={currency}
        />
      )}

      {/* Scope Filter Tabs */}
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-1.5 rounded-xl bg-surface-muted p-1 border border-border">
          {[
            { id: "all", label: "All Ledger" },
            { id: "project", label: "🌐 Project Shared" },
            { id: "personal", label: "🔒 Personal Finance" },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setScopeFilter(s.id as any)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                scopeFilter === s.id
                  ? "bg-surface text-foreground shadow border border-border"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="rounded-xl bg-surface border border-border px-3 py-1.5 text-xs font-bold text-foreground focus:outline-none"
          >
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="amount_desc">Amount: High → Low</option>
            <option value="amount_asc">Amount: Low → High</option>
          </select>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by category, description, person, or project..."
              className="w-full rounded-xl bg-surface border border-border py-2.5 pl-10 pr-4 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x">
            {["all", "expense", "income", "funding", "transfer"].map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition-all whitespace-nowrap shrink-0 ${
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

        {/* Secondary Detailed Filters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {/* My Role Filter */}
          <select
            value={myRoleFilter}
            onChange={(e) => setMyRoleFilter(e.target.value as any)}
            className="rounded-xl bg-surface border border-border p-2 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">👤 All Roles</option>
            <option value="paid_by_me">Paid by me</option>
            <option value="for_me">For me (My share)</option>
            <option value="owed_to_me">Owed to me</option>
            <option value="i_owe">I owe</option>
          </select>

          {/* Project Filter */}
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl bg-surface border border-border p-2 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">📁 All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.emoji} {p.name}
              </option>
            ))}
          </select>

          {/* Person Filter */}
          <select
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="rounded-xl bg-surface border border-border p-2 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">🤝 All People</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.user_name || (m.user_email ? m.user_email.split("@")[0] : "Co-founder")}
              </option>
            ))}
          </select>

          {/* Settlement Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="rounded-xl bg-surface border border-border p-2 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">⚖️ All Statuses</option>
            <option value="settled">Settled</option>
            <option value="outstanding">Outstanding</option>
          </select>
        </div>
      </div>

      {/* Transactions List */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
        {transactionsLoading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-surface-muted animate-pulse" />
            ))}
          </div>
        ) : transactionsError ? (
          <div className="py-10 text-center space-y-3">
            <div className="text-xs text-muted-foreground">Couldn&apos;t load transactions.</div>
            <button
              onClick={() => refetchTransactions()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <DollarSign className="mx-auto h-8 w-8 text-rose-600 dark:text-rose-400" />
            <div className="text-xs font-bold text-foreground">
              {scopeFilter === "project" ? "No shared expenses yet." : scopeFilter === "personal" ? "No personal transactions recorded yet." : "No transactions recorded yet."}
            </div>
            <div className="text-xs text-muted-foreground">Log your first expense, funding, or income to start tracking.</div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {filterType === "expense" ? "No expenses match the selected filter." : filterType === "income" ? "No income recorded yet." : "No transactions match the selected filter."}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((tx) => {
              const txScope = tx.scope || (tx.splits && tx.splits.length > 0 ? "project" : "personal");
              const isSharedExpense = txScope === "project" && tx.type === "expense" && !!tx.split_mode && tx.splits && tx.splits.length > 1;

              return (
                <div
                  key={tx.id}
                  className={`py-3.5 px-3 flex items-start justify-between gap-3 relative hover:bg-surface-muted/50 rounded-xl transition-colors cursor-pointer border-l-4 ${
                    isSharedExpense
                      ? "border-l-rose-500 bg-rose-500/5"
                      : tx.type === "funding"
                      ? "border-l-purple-500"
                      : tx.type === "income"
                      ? "border-l-emerald-500"
                      : txScope === "personal"
                      ? "border-l-purple-400/50"
                      : "border-l-border"
                  }`}
                  onClick={() => setSelectedDetailTx(tx)}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-foreground truncate">
                        {tx.description || tx.category}
                      </span>
                      {renderTypeBadge(tx.type)}
                      {isSharedExpense && (
                        <span className="rounded px-1.5 py-0.2 text-[9px] font-extrabold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Shared
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatDate(tx.transaction_date)}</span>
                      <span>•</span>
                      <span>
                        {tx.type === "funding"
                          ? `Contributed by ${memberNameById.get(tx.paid_by) || "Co-founder"}`
                          : tx.type === "income"
                          ? `Received by ${memberNameById.get(tx.paid_by) || "Co-founder"}`
                          : `Paid by ${memberNameById.get(tx.paid_by) || "Co-founder"}`}
                      </span>
                      {isSharedExpense && tx.splits && (
                        <>
                          <span>•</span>
                          <span>Split with {tx.splits.filter(s => s.profile_id !== tx.paid_by).map(s => memberNameById.get(s.profile_id) || "Co-founder").join(", ")}</span>
                        </>
                      )}
                    </div>

                    {isSharedExpense && !settlementsError && currentProfile && (
                      <div onClick={(e) => e.stopPropagation()} className="pt-1">
                        <SplitSettlements
                          transaction={tx}
                          currentUserId={currentProfile.id}
                          members={members}
                          settlements={settlements}
                          projects={projects}
                          currency={currency}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className={`text-sm font-extrabold font-numeric ${
                      tx.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                    }`}>
                      {tx.type === "expense" ? "-" : "+"}{formatCurrency(tx.amount, currency)}
                    </div>

                    {!isViewer && (
                      <div className="relative">
                        <button
                          onClick={() => setActiveMenuId(activeMenuId === tx.id ? null : tx.id)}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
                          title="Transaction options"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {activeMenuId === tx.id && (
                          <div className="absolute right-0 top-7 z-30 w-36 rounded-xl bg-surface border border-border shadow-xl p-1 text-xs space-y-0.5 animate-fade-in">
                            <button
                              onClick={() => {
                                setActiveMenuId(null);
                                setSelectedDetailTx(tx);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted transition-colors"
                            >
                              <Eye className="h-3.5 w-3.5 text-primary" /> View Details
                            </button>
                            <button
                              onClick={() => {
                                setActiveMenuId(null);
                                setEditingTransaction(tx);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted transition-colors"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-primary" /> Edit
                            </button>
                            <button
                              onClick={() => {
                                setActiveMenuId(null);
                                setDeletingTransaction(tx);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transaction Detail Modal */}
      {currentProfile && (
        <TransactionDetailModal
          isOpen={selectedDetailTx !== null}
          transaction={selectedDetailTx}
          onClose={() => setSelectedDetailTx(null)}
          members={members}
          settlements={settlements}
          projects={projects}
          currency={currency}
          currentUserId={currentProfile.id}
          isViewer={isViewer}
          onEdit={(tx) => setEditingTransaction(tx)}
          onDelete={(tx) => setDeletingTransaction(tx)}
        />
      )}

      {/* Edit Transaction Drawer */}
      <QuickAddSheet
        isOpen={editingTransaction !== null}
        transactionToEdit={editingTransaction}
        onClose={() => setEditingTransaction(null)}
      />

      {/* Delete Transaction Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deletingTransaction !== null}
        title="Delete Transaction?"
        description={
          deletingTransaction ? (
            <div>
              <p className="font-bold text-foreground">{deletingTransaction.description || deletingTransaction.category}</p>
              <p className="mt-1">Amount: {formatCurrency(deletingTransaction.amount, currency)}</p>
              <p className="mt-1 text-rose-600 dark:text-rose-400">
                This will permanently delete this transaction and update treasury cash, burn rate, and co-founder split settlements.
              </p>
            </div>
          ) : ""
        }
        confirmLabel="Delete Transaction"
        variant="destructive"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeletingTransaction(null)}
      />
    </div>
  );
}
