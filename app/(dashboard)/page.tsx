"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { formatCurrency } from "@/lib/utils";
import { DollarSign, TrendingDown, ArrowUpRight, Handshake, ChevronRight, Activity, Plus } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const metrics = MockStore.calculateMetrics();
  const debts = MockStore.calculateDebts();
  const productCosts = MockStore.calculateProductCosts();
  const recentTx = MockStore.getTransactions().slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Home Title & Quick Add Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Venture Treasury</h2>
          <p className="text-xs text-muted-foreground">Co-founder ledger & real-time runway overview</p>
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
          <div suppressHydrationWarning className="mt-2 text-xl font-extrabold text-foreground font-numeric">
            {formatCurrency(metrics.availableCash)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Funding: {formatCurrency(metrics.totalFunding)}
          </div>
        </div>

        {/* Monthly Burn Rate */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Monthly Burn</span>
            <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div suppressHydrationWarning className="mt-2 text-xl font-extrabold text-rose-600 dark:text-rose-400 font-numeric">
            {formatCurrency(metrics.monthlyBurnRate)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Expenses: {formatCurrency(metrics.totalExpense)}
          </div>
        </div>

        {/* Total Income */}
        <div className="glass-card rounded-2xl p-4 border border-border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Income</span>
            <ArrowUpRight className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div suppressHydrationWarning className="mt-2 text-xl font-extrabold text-blue-600 dark:text-blue-400 font-numeric">
            {formatCurrency(metrics.totalIncome)}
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
          <div className="mt-2 text-xl font-extrabold text-amber-600 dark:text-amber-400 font-numeric">
            {formatCurrency(metrics.pendingSplitTotal)}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground font-medium">
            Unsettled co-founder debts
          </div>
        </div>
      </div>

      {/* Net Split Debt Matrix ("Who owes whom?") */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Handshake className="h-4 w-4 text-amber-500" /> Net Split Matrix (Who Owes Whom)
          </h3>
          <span className="text-[11px] text-muted-foreground font-medium">Pairwise Net Settlement</span>
        </div>

        {debts.length === 0 ? (
          <div className="py-4 text-center text-xs text-muted-foreground">
            ✓ All co-founder expenses are currently settled. No pending debts!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {debts.map((d, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl bg-surface-muted p-3.5 border border-border text-xs"
              >
                <div className="text-foreground">
                  <span className="font-bold">{d.from_name}</span> owes{" "}
                  <span className="font-bold">{d.to_name}</span>
                </div>
                <div className="font-numeric text-sm font-extrabold text-amber-600 dark:text-amber-400">
                  {formatCurrency(d.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Product Costs Summary */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" /> Cost Distribution by Product
          </h3>
          <Link href="/projects" className="text-xs text-primary font-semibold hover:underline flex items-center gap-0.5">
            View Projects <ChevronRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="space-y-3" suppressHydrationWarning>
          {productCosts.map((pc) => (
            <div key={pc.projectId} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <span>{pc.emoji}</span> {pc.projectName}
                </span>
                <span className="font-numeric font-bold text-foreground">
                  {formatCurrency(pc.totalExpense)} ({pc.percentage.toFixed(1)}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted border border-border">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${pc.percentage}%`, backgroundColor: pc.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
