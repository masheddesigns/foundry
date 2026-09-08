"use client";

import { useMemo } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useOrg } from "@/components/org-context";
import { useDashboardData, useCurrentUser } from "@/features/shared/hooks/use-org-data";
import { SettleUpPanel } from "@/features/finance/components/settle-up-panel";
import { FinancialEngine } from "@/lib/financial-engine";
import { APP_VERSION } from "@/lib/version";
import { DollarSign, TrendingDown, ArrowUpRight, Handshake, ChevronRight, Activity, CalendarDays, ListChecks, RefreshCw, UserCheck, ArrowDownLeft, Wallet, CreditCard } from "lucide-react";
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
  const settlements = useMemo(() => data?.settlements ?? [], [data?.settlements]);
  const transactions = useMemo(() => data?.transactions ?? [], [data?.transactions]);
  const projects = data?.projects ?? [];
  const profiles = useMemo(() => data?.profiles ?? [], [data?.profiles]);
  const currentUserId = current?.profile?.id ?? "";

  const myPosition = useMemo(() => {
    if (!currentUserId || !transactions) {
      return { paidByMe: 0, myShare: 0, owedToMe: 0, iOwe: 0, netPosition: 0 };
    }
    let paidByMe = 0;
    let myShare = 0;

    transactions.forEach((t) => {
      if (t.deleted_at) return;
      if (t.paid_by === currentUserId) {
        paidByMe += t.amount;
      }
      if (t.splits && t.splits.length > 0) {
        const s = t.splits.find((sp) => sp.profile_id === currentUserId);
        if (s) myShare += s.amount;
      } else if (t.paid_by === currentUserId) {
        myShare += t.amount;
      }
    });

    const balances = FinancialEngine.calculateUserBalances(transactions, profiles, settlements, currentUserId);
    const owedToMe = balances.owedToYou.reduce((s, b) => s + b.amount, 0);
    const iOwe = balances.youOwe.reduce((s, b) => s + b.amount, 0);
    const netPosition = owedToMe - iOwe;

    return { paidByMe, myShare, owedToMe, iOwe, netPosition };
  }, [transactions, currentUserId, profiles, settlements]);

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
      {/* Home Title */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Venture Treasury</h2>
          <p className="text-xs text-muted-foreground">Co-founder ledger & real-time runway overview ({currency})</p>
        </div>
      </div>

      {/* First-time onboarding: show when no transactions exist yet */}
      {transactions.length === 0 && recentTx.length === 0 && (
        <div className="glass-card rounded-2xl p-5 border border-primary/30 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Welcome to Foundry — log your first entry</h3>
          <p className="text-xs text-muted-foreground">
            Tap <span className="font-bold text-foreground">+ Quick Add</span> below to record an expense,
            funding, or income. Splits settle automatically between co-founders.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Link href="/transactions" className="rounded-xl bg-primary px-3 py-1.5 font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors">
              Go to Transactions
            </Link>
            <Link href="/projects" className="rounded-xl bg-surface-muted border border-border px-3 py-1.5 font-bold text-foreground hover:bg-surface transition-colors">
              Create a Project
            </Link>
          </div>
        </div>
      )}

      {/* MY POSITION SECTION */}
      {currentUserId && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-primary" /> My Financial Position
            </h3>
            <span className={`text-xs font-extrabold font-numeric ${myPosition.netPosition >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
              Net: {myPosition.netPosition >= 0 ? "+" : ""}{formatCurrency(myPosition.netPosition, currency)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" suppressHydrationWarning>
            {/* Paid by me */}
            <div className="glass-card rounded-2xl p-3.5 border border-border">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] font-semibold uppercase tracking-wider">Paid by me</span>
                <Wallet className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-extrabold text-foreground font-numeric truncate">
                {formatCurrency(myPosition.paidByMe, currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">Total out of pocket</div>
            </div>

            {/* For me (My Share) */}
            <div className="glass-card rounded-2xl p-3.5 border border-border">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] font-semibold uppercase tracking-wider">For me</span>
                <CreditCard className="h-3.5 w-3.5 text-amber-500" />
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-extrabold text-foreground font-numeric truncate">
                {formatCurrency(myPosition.myShare, currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">My actual cost share</div>
            </div>

            {/* Owed to me */}
            <div className="glass-card rounded-2xl p-3.5 border border-emerald-500/20">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Owed to me</span>
                <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-numeric truncate">
                {formatCurrency(myPosition.owedToMe, currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">Others owe you</div>
            </div>

            {/* I owe */}
            <div className="glass-card rounded-2xl p-3.5 border border-rose-500/20">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">I owe</span>
                <TrendingDown className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 font-numeric truncate">
                {formatCurrency(myPosition.iOwe, currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">You owe others</div>
            </div>

            {/* Net Position */}
            <div className="glass-card rounded-2xl p-3.5 border border-border col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-[10px] font-semibold uppercase tracking-wider">My Net</span>
                <DollarSign className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className={`mt-1.5 text-base sm:text-lg font-extrabold font-numeric truncate ${myPosition.netPosition >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {myPosition.netPosition >= 0 ? "+" : ""}{formatCurrency(myPosition.netPosition, currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">Overall personal balance</div>
            </div>
          </div>
        </div>
      )}

      {/* VENTURE POSITION SECTION */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <DollarSign className="h-4 w-4 text-primary" /> Venture Treasury Position
        </h3>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" suppressHydrationWarning>
          {/* Venture Position */}
          <div className="glass-card rounded-2xl p-4 border border-border">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Venture Net</span>
              <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-foreground font-numeric truncate">
              {formatCurrency(metrics.availableCash, currency)}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-medium">
              Funding + Revenue − Expenses
            </div>
          </div>

          {/* Last 30 Days - Venture Expenses */}
          <div className="glass-card rounded-2xl p-4 border border-border">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Last 30 Days</span>
              <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 font-numeric truncate">
              {formatCurrency(metrics.monthlyBurnRate, currency)}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-medium">
              Venture expenses (30-day)
            </div>
          </div>

          {/* Venture Revenue */}
          <div className="glass-card rounded-2xl p-4 border border-border">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Venture Revenue</span>
              <ArrowUpRight className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div suppressHydrationWarning className="mt-2 text-lg sm:text-xl font-extrabold text-blue-600 dark:text-blue-400 font-numeric truncate">
              {formatCurrency(metrics.totalIncome, currency)}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-medium">
              Total venture earnings
            </div>
          </div>

          {/* Founder Funding */}
          <div className="glass-card rounded-2xl p-4 border border-border">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Founder Funding</span>
              <Handshake className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-extrabold text-purple-600 dark:text-purple-400 font-numeric truncate">
              {formatCurrency(metrics.totalFunding, currency)}
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-medium">
              Founder contributions
            </div>
          </div>
        </div>
      </div>

      {/* Global Balances & Settle Up (Personalized Founder Balances) */}
      {currentUserId && (
        <SettleUpPanel
          transactions={transactions}
          settlements={settlements}
          members={members}
          projects={projects}
          currentUserId={currentUserId}
          currency={currency}
        />
      )}

      {/* Planning Strip: Upcoming Events + Open Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
      </div>

      {/* Project Performance (Revenue vs Expenses vs Net Result) */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" /> Project Performance
          </h3>
          <Link href="/projects" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
            View Projects <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {data?.projects?.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground font-medium">
            No active venture projects recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {(data?.projects ?? []).map((p) => {
              const projTx = transactions.filter((t) => t.project_id === p.id && (t.scope || "project") === "project");
              const revenue = projTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
              const expenses = projTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
              const netResult = revenue - expenses;

              return (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-foreground truncate block">{p.emoji} {p.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      Revenue {formatCurrency(revenue, currency)} · Expenses {formatCurrency(expenses, currency)}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`font-extrabold font-numeric text-xs ${netResult >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      {netResult >= 0 ? "+" : ""}{formatCurrency(netResult, currency)}
                    </span>
                    <div className="text-[10px] text-muted-foreground font-medium">
                      Net Result
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Activity */}
      {recentTx.length > 0 && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Recent Activity
            </h3>
            <Link href="/transactions" className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
              View All <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {recentTx.map((tx) => {
              const isPaidByMe = tx.paid_by === currentUserId;
              const isPersonal = tx.scope === "personal";
              const isExpense = tx.type === "expense";
              const mySplit = tx.splits?.find((s) => s.profile_id === currentUserId);

              let badgeText = "";
              let badgeStyle = "bg-surface-muted text-muted-foreground border-border";

              if (isPersonal) {
                badgeText = "Personal";
                badgeStyle = "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
              } else if (tx.type === "income") {
                badgeText = "Revenue";
                badgeStyle = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
              } else if (tx.type === "funding") {
                badgeText = "Funding";
                badgeStyle = "bg-blue-500/10 text-primary border-blue-500/20";
              } else if (isExpense) {
                if (isPaidByMe) {
                  if (tx.splits && tx.splits.length > 1) {
                    const othersOwe = tx.splits.filter((s) => s.profile_id !== currentUserId).reduce((sum, s) => sum + s.amount, 0);
                    badgeText = `Paid by you · Owed ${formatCurrency(othersOwe, currency)}`;
                    badgeStyle = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
                  } else {
                    badgeText = "Paid by you";
                    badgeStyle = "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
                  }
                } else {
                  if (mySplit) {
                    badgeText = `You owe ${formatCurrency(mySplit.amount, currency)}`;
                    badgeStyle = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
                  } else {
                    badgeText = "Venture Expense";
                    badgeStyle = "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
                  }
                }
              }

              return (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-foreground truncate">{tx.description || tx.category}</span>
                      {badgeText && (
                        <span className={`rounded-md px-1.5 py-0.2 text-[9px] font-extrabold uppercase shrink-0 border ${badgeStyle}`}>
                          {badgeText}
                        </span>
                      )}
                    </div>
                    <span className="text-muted-foreground text-[11px] truncate block mt-0.5">
                      {formatDate(tx.transaction_date)} · {tx.category}
                    </span>
                  </div>
                  <span className={`font-extrabold font-numeric shrink-0 ${tx.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {tx.type === "expense" ? "-" : "+"}{formatCurrency(tx.amount, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="text-center text-[10px] text-muted-foreground/50 pb-10 pt-2">
        Foundry {APP_VERSION}
      </div>
    </div>
  );
}
