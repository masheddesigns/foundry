"use client";

import { useDashboardData } from "@/features/dashboard/hooks/use-dashboard-data";
import { formatCurrency, formatTimeAgo } from "@/lib/utils";
import { Wallet, TrendingUp, TrendingDown, Landmark, Users, ArrowUpRight, ArrowDownRight, Layers, Plus } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const { data, isLoading } = useDashboardData();

  if (isLoading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  const { metrics, debts, productCosts, recentTransactions, projects, profiles } = data;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const profileMap = new Map(profiles.map((pr) => [pr.id, pr]));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 1. 💰 Available Cash Hero */}
      <div className="glass-card glow-blue rounded-3xl p-6 border border-blue-500/20 bg-gradient-to-br from-slate-900/90 via-slate-900/60 to-blue-950/40">
        <div className="flex items-center justify-between text-slate-400">
          <span className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 text-blue-400">
            <Wallet className="h-4 w-4" /> Available Cash
          </span>
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
            Active Treasury
          </span>
        </div>
        <div className="mt-3 text-4xl sm:text-5xl font-extrabold tracking-tight text-white font-mono">
          {formatCurrency(metrics.availableCash)}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          Net liquidity available across funding, income, and business expenses.
        </p>
      </div>

      {/* 2. 💸 Income | Expense | Funding Grid */}
      <div className="grid grid-cols-3 gap-3">
        {/* Income */}
        <div className="glass-card rounded-2xl p-4 border border-emerald-500/20 bg-emerald-950/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <TrendingUp className="h-4 w-4" /> Income
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-white font-mono">
            {formatCurrency(metrics.totalIncome, "USD", true)}
          </div>
        </div>

        {/* Expense */}
        <div className="glass-card rounded-2xl p-4 border border-rose-500/20 bg-rose-950/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
            <TrendingDown className="h-4 w-4" /> Expense
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-white font-mono">
            {formatCurrency(metrics.totalExpense, "USD", true)}
          </div>
        </div>

        {/* Funding */}
        <div className="glass-card rounded-2xl p-4 border border-blue-500/20 bg-blue-950/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-400">
            <Landmark className="h-4 w-4" /> Funding
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-white font-mono">
            {formatCurrency(metrics.totalFunding, "USD", true)}
          </div>
        </div>
      </div>

      {/* 3. 🤝 Pending Split / Who Owes Whom */}
      <div className="glass-card rounded-2xl p-5 border border-white/10">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-purple-400" /> Who Owes Whom? (Pending Splits)
          </h3>
          <span className="text-xs font-mono font-bold text-purple-300">
            ${metrics.pendingSplitTotal.toLocaleString()} pending
          </span>
        </div>

        {debts.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">All team splits are balanced!</p>
        ) : (
          <div className="mt-3 space-y-2">
            {debts.map((d, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-xl bg-slate-900/60 p-3 text-xs border border-white/5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-200">{d.from_name}</span>
                  <span className="text-slate-400">owes</span>
                  <span className="font-semibold text-blue-400">{d.to_name}</span>
                </div>
                <span className="font-mono font-bold text-emerald-400">
                  ${d.amount.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. 📊 Which product is costing the most? */}
      <div className="glass-card rounded-2xl p-5 border border-white/10">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-400" /> Product Cost Breakdown
          </h3>
          <Link href="/projects" className="text-xs text-blue-400 hover:underline">
            View Projects →
          </Link>
        </div>

        <div className="mt-4 space-y-3">
          {productCosts.map((pc) => (
            <div key={pc.projectId} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <span>{pc.emoji}</span> {pc.projectName}
                </span>
                <span className="font-mono text-slate-300 font-medium">
                  {formatCurrency(pc.totalExpense)} ({pc.percentage}%)
                </span>
              </div>
              {/* Progress bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(pc.percentage, 4)}%`,
                    backgroundColor: pc.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. 💳 Recent Transactions */}
      <div className="glass-card rounded-2xl p-5 border border-white/10">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Recent Activity</h3>
          <Link href="/transactions" className="text-xs text-blue-400 hover:underline">
            See All →
          </Link>
        </div>

        <div className="mt-4 divide-y divide-white/5">
          {recentTransactions.map((t) => {
            const project = t.project_id ? projectMap.get(t.project_id) : null;
            const payer = profileMap.get(t.paid_by);

            return (
              <div key={t.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl font-bold ${
                      t.type === "expense"
                        ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                        : t.type === "income"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                    }`}
                  >
                    {t.type === "expense" ? (
                      <ArrowDownRight className="h-5 w-5" />
                    ) : (
                      <ArrowUpRight className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {t.description || t.category}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{project ? `${project.emoji} ${project.name}` : "General"}</span>
                      <span>•</span>
                      <span>Paid by {payer?.name || "Self"}</span>
                      <span>•</span>
                      <span>{formatTimeAgo(t.transaction_date)}</span>
                    </div>
                  </div>
                </div>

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
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
