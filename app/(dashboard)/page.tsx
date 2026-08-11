"use client";

import { formatCurrency, formatDate } from "@/lib/utils";
import { useOrg } from "@/components/org-context";
import { useDashboardData, useCurrentUser } from "@/features/shared/hooks/use-org-data";
import { SettleUpPanel } from "@/features/finance/components/settle-up-panel";
import { APP_VERSION } from "@/lib/version";
import { DollarSign, TrendingDown, ArrowUpRight, Handshake, ChevronRight, Activity, CalendarDays, ListChecks, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const { currentOrg } = useOrg();
  const currency = currentOrg?.currency || "INR";
  const { data, isLoading, isError, refetch } = useDashboardData();
  const { data: current } = useCurrentUser();

  const metrics = data?.metrics;
  const debts = data?.debts ?? [];
  const productCosts = data?.productCosts ?? [];
  const recentTx = data?.recentTransactions ?? [];
  const openTasks = data?.openTasks ?? [];
  const upcomingEvents = data?.upcomingEvents ?? [];
  const pendingSplitTotal = data?.pendingSplitTotal ?? 0;
  const members = data?.members ?? [];
  const settlements = data?.settlements ?? [];
  const transactions = data?.transactions ?? [];
  const currentUserId = current?.profile?.id ?? "";

  if (isLoading || !metrics) {
    return (
      <div className="space-y-6 animate-fade-in pb-16">
        <div className="h-6 w-56 rounded-xl bg-surface-muted animate-pulse" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="glass-card rounded-2xl p-4 border border-border h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6 animate-fade-in pb-16">
        <div className="glass-card rounded-2xl p-10 border border-border text-center space-y-3">
          <div className="text-xs text-muted-foreground">Couldn&apos;t load your treasury data.</div>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Home Title & Quick Add Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Venture Treasury</h2>
          <p className="text-xs text-muted-foreground">Co-founder ledger & real-time runway overview ({currency})</p>
        </div>
      </div>

      {/* Hero Financial Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" suppressHydrationWarning>
        {/* Available Cash */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Available Cash</span>
            <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-foreground font-numeric truncate">
            {formatCurrency(metrics.availableCash, currency)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Funding: {formatCurrency(metrics.totalFunding, currency)}
          </div>
        </div>

        {/* Monthly Burn Rate */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Monthly Burn</span>
            <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 font-numeric truncate">
            {formatCurrency(metrics.monthlyBurnRate, currency)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Expenses: {formatCurrency(metrics.totalExpense, currency)}
          </div>
        </div>

        {/* Total Income */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Income</span>
            <ArrowUpRight className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-blue-600 dark:text-blue-400 font-numeric truncate">
            {formatCurrency(metrics.totalIncome, currency)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Revenue & payouts
          </div>
        </div>

        {/* Pending Splits */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Pending Splits</span>
            <Handshake className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-extrabold text-amber-600 dark:text-amber-400 font-numeric truncate">
            {formatCurrency(metrics.pendingSplitTotal, currency)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Unsettled co-founder debts
          </div>
        </div>
      </div>

      {/* Global Balances & Settle Up */}
      {currentUserId && (
        <SettleUpPanel
          transactions={transactions}
          settlements={settlements}
          members={members}
          currentUserId={currentUserId}
          currency={currency}
        />
      )}

      {/* Planning strip: upcoming events + open tasks + outstanding */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" /> Upcoming Events
            </h3>
            <Link href="/planning" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
              Planning <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground font-medium">
              No upcoming events scheduled.
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground truncate pr-2">{ev.title}</span>
                  <span className="text-muted-foreground shrink-0">{formatDate(ev.start_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" /> Open Tasks
            </h3>
            <Link href="/projects" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
              Projects <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {openTasks.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground font-medium">
              All caught up — no open tasks.
            </div>
          ) : (
            <div className="space-y-2">
              {openTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground truncate pr-2">{t.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                    t.priority === "urgent" ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-blue-500/20 text-primary"
                  }`}>
                    {t.priority}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Handshake className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Outstanding
            </h3>
            <Link href="/transactions" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
              Transactions <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground font-medium">Unpaid split balance</span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400 font-numeric">
                {formatCurrency(pendingSplitTotal, currency)}
              </span>
            </div>
            {debts.length === 0 ? (
              <div className="py-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                ✓ Everything settled
              </div>
            ) : (
              <div className="space-y-1">
                {debts.slice(0, 3).map((d, i) => (
                  <div key={i} className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground truncate pr-2">
                      {d.from_name} → {d.to_name}
                    </span>
                    <span className="font-bold text-foreground shrink-0">{formatCurrency(d.amount, currency)}</span>
                  </div>
                ))}
                {debts.length > 3 && (
                  <div className="text-[10px] text-muted-foreground">+{debts.length - 3} more pairs</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Net Split Matrix & Product Costs */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Handshake className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Net Split Matrix (Who Owes Whom)
          </h3>
          <span className="text-[11px] text-muted-foreground font-medium">Pairwise Net Settlement</span>
        </div>

        {debts.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground font-medium">
            ✓ All co-founder expenses are currently settled. No pending debts!
          </div>
        ) : (
          <div className="divide-y divide-border">
            {debts.map((d, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-foreground truncate">{d.from_name}</span>
                  <span className="text-muted-foreground shrink-0">owes</span>
                  <span className="font-bold text-foreground truncate">{d.to_name}</span>
                </div>
                <div className="font-extrabold text-amber-600 dark:text-amber-400 font-numeric shrink-0">
                  {formatCurrency(d.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cost Distribution by Product */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" /> Cost Distribution by Product
          </h3>
          <Link href="/projects" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
            View Projects <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {productCosts.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground font-medium">
            No active venture projects recorded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {productCosts.map((pc) => (
              <div key={pc.projectId} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span className="text-foreground font-bold truncate min-w-0">{pc.emoji} {pc.projectName}</span>
                  <span className="text-muted-foreground font-numeric shrink-0">{formatCurrency(pc.totalExpense, currency)} ({pc.percentage.toFixed(1)}%)</span>
                </div>
                <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                  <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${pc.percentage}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {recentTx.length > 0 && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Recent Transactions
            </h3>
            <Link href="/transactions" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
              View All <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {recentTx.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-foreground truncate block">{tx.description || tx.category}</span>
                  <span className="text-muted-foreground text-[11px] truncate block">{tx.category}</span>
                </div>
                <span className={`font-extrabold font-numeric shrink-0 ${tx.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {tx.type === "expense" ? "-" : "+"}{formatCurrency(tx.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="text-center text-[10px] text-muted-foreground/50 pb-10 pt-2">
        Foundry {APP_VERSION}
      </div>
    </div>
  );
}
