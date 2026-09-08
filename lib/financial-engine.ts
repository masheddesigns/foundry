import { Transaction, Project, Profile, DebtOwed, DashboardMetrics, ProductCostSummary, FounderSettlementSummary, Settlement, PersonBalance, UserBalances, SettlementSplit, AnalyticsData, AnalyticsProjectPerformance, PersonalFinanceSummary, VentureSummary, ProjectFinanceSummary } from "@/types";

export class FinancialEngine {
  /**
   * Confirmed settlement amount recorded against a split.
   * Reversed settlements are excluded: a reversal restores the outstanding
   * balance. (Production queries also filter reversed rows, but the engine
   * must not depend on caller filtering for money correctness.)
   */
  private static settledAmountForSplit(splitId: string | undefined, settlements: Settlement[]): number {
    if (!splitId) return 0;
    return settlements
      .filter((s) => s.split_id === splitId && s.status === "confirmed" && !s.reversed_at)
      .reduce((sum, s) => sum + (s.amount || 0), 0);
  }
  /**
   * Calculate Venture Position (Net): Funding + Income - Expense
   */
  static calculateAvailableCash(transactions: Transaction[]): number {
    let funding = 0;
    let income = 0;
    let expense = 0;

    transactions.forEach((t) => {
      if ((t.scope || "project") === "project") {
        if (t.type === "funding") funding += t.amount;
        if (t.type === "income") income += t.amount;
        if (t.type === "expense") expense += t.amount;
      }
    });

    return funding + income - expense;
  }

  /**
   * Calculate overall dashboard metrics. Pending split balance is derived from
   * the confirmed settlements table (single source of truth) reduced against
   * each split amount; the legacy transaction_splits.is_settled flag is not
   * consulted for settlement state.
   */
  static calculateMetrics(transactions: Transaction[], currentUserId: string = "", settlements: Settlement[] = []): DashboardMetrics {
    let totalIncome = 0;
    let totalExpense = 0;
    let totalFunding = 0;
    let totalTransfers = 0;
    let pendingSplitTotal = 0;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    let expensesThisMonth = 0;
    let revenueThisMonth = 0;

    transactions.forEach((t) => {
      const isProjectScope = (t.scope || "project") === "project";

      // Venture dashboard metrics must strictly evaluate project-scope transactions
      if (isProjectScope) {
        const txDate = t.transaction_date ? new Date(t.transaction_date) : new Date();

        if (t.type === "income") {
          totalIncome += t.amount;
          if (txDate >= thirtyDaysAgo) revenueThisMonth += t.amount;
        }
        if (t.type === "expense") {
          totalExpense += t.amount;
          if (txDate >= thirtyDaysAgo) expensesThisMonth += t.amount;
        }
        if (t.type === "funding") {
          totalFunding += t.amount;
        }
        if (t.type === "transfer") {
          totalTransfers += t.amount;
        }
      }

      // Pending split calculations for current user: others owe current user
      // the outstanding remainder of their split after confirmed settlements.
      if (isProjectScope && t.type === "expense" && t.splits && t.splits.length > 0) {
        if (t.paid_by === currentUserId) {
          t.splits.forEach((s) => {
            if (s.profile_id !== currentUserId && s.amount > 0) {
              const outstanding = Math.max(0, (s.amount || 0) - FinancialEngine.settledAmountForSplit(s.id, settlements));
              pendingSplitTotal += outstanding;
            }
          });
        }
      }
    });

    const availableCash = totalFunding + totalIncome - totalExpense;

    return {
      availableCash,
      totalIncome,
      totalExpense,
      totalFunding,
      totalTransfers,
      pendingSplitTotal,
      monthlyBurnRate: expensesThisMonth,
    };
  }

  /**
   * Exact Net Debt Matrix Settlement Calculation ("Who owes whom?")
   */
  static calculateDebts(transactions: Transaction[], profiles: Profile[], settlements: Settlement[] = []): DebtOwed[] {
    const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

    // Matrix: debtorId -> creditorId -> amount
    const matrix: Record<string, Record<string, number>> = {};

    transactions.forEach((t) => {
      if ((t.scope || "project") !== "project" || t.type !== "expense" || !t.paid_by || !t.splits || t.splits.length === 0) return;

      const payerId = t.paid_by;

      t.splits.forEach((s) => {
        const settledAmount = FinancialEngine.settledAmountForSplit(s.id, settlements);
        const outstanding = Math.max(0, (s.amount || 0) - settledAmount);

        if (s.profile_id !== payerId && s.amount > 0 && outstanding > 0) {
          const debtor = s.profile_id;
          const creditor = payerId;

          if (!matrix[debtor]) matrix[debtor] = {};
          matrix[debtor][creditor] = (matrix[debtor][creditor] || 0) + outstanding;
        }
      });
    });

    // Simplify net balances between pairs of founders
    const debtList: DebtOwed[] = [];
    const processedPairs = new Set<string>();

    Object.keys(matrix).forEach((userA) => {
      Object.keys(matrix[userA]).forEach((userB) => {
        const pairKey = [userA, userB].sort().join(":");
        if (processedPairs.has(pairKey)) return;
        processedPairs.add(pairKey);

        const aOwesB = matrix[userA]?.[userB] || 0;
        const bOwesA = matrix[userB]?.[userA] || 0;
        const netDifference = aOwesB - bOwesA;

        if (netDifference > 0) {
          debtList.push({
            from_id: userA,
            from_name: profileMap.get(userA) || "Teammate",
            to_id: userB,
            to_name: profileMap.get(userB) || "Teammate",
            amount: Math.round(netDifference * 100) / 100,
          });
        } else if (netDifference < 0) {
          debtList.push({
            from_id: userB,
            from_name: profileMap.get(userB) || "Teammate",
            to_id: userA,
            to_name: profileMap.get(userA) || "Teammate",
            amount: Math.round(Math.abs(netDifference) * 100) / 100,
          });
        }
      });
    });

    return debtList;
  }

  /**
   * Product Cost Breakdown
   */
  static calculateProductCosts(transactions: Transaction[], projects: Project[]): ProductCostSummary[] {
    const projectCostMap = new Map<string, number>();
    let totalExpenses = 0;

    transactions.forEach((t) => {
      if (t.type === "expense" && t.project_id) {
        const current = projectCostMap.get(t.project_id) || 0;
        projectCostMap.set(t.project_id, current + t.amount);
        totalExpenses += t.amount;
      }
    });

    return projects.map((p) => {
      const exp = projectCostMap.get(p.id) || 0;
      return {
        projectId: p.id,
        projectName: p.name,
        emoji: p.emoji,
        color: p.color,
        totalExpense: exp,
        percentage: totalExpenses > 0 ? Math.round((exp / totalExpenses) * 100) : 0,
      };
    }).sort((a, b) => b.totalExpense - a.totalExpense);
  }

  /**
   * Founder settlement summaries (equal split of expense pool across profiles)
   */
  static calculateFounderSettlementSummaries(transactions: Transaction[], profiles: Profile[]): FounderSettlementSummary[] {
    if (profiles.length === 0) return [];

    let totalExpensePool = 0;
    const paidByMap: Record<string, number> = {};
    profiles.forEach((p) => (paidByMap[p.id] = 0));

    transactions.forEach((t) => {
      if (t.type === "expense") {
        totalExpensePool += t.amount;
        paidByMap[t.paid_by] = (paidByMap[t.paid_by] || 0) + t.amount;
      }
    });

    const fairShare = totalExpensePool / profiles.length;

    return profiles.map((p) => {
      const totalPaid = paidByMap[p.id] || 0;
      const netSettlement = totalPaid - fairShare;

      let status: FounderSettlementSummary["status"] = "settled";
      if (netSettlement > 0.01) status = "creditor";
      if (netSettlement < -0.01) status = "debtor";

      return {
        profileId: p.id,
        profileName: p.name,
        totalPaid,
        fairShare,
        netSettlement,
        status,
      };
    });
  }

  /**
   * Per-person outstanding balances from the current user's perspective.
   * Never consults the stale transaction_splits.is_settled flag — every
   * outstanding amount is derived from the confirmed settlements table.
   */
  static calculateUserBalances(
    transactions: Transaction[],
    profiles: Profile[],
    settlements: Settlement[],
    currentUserId: string,
  ): UserBalances {
    const oweMap = new Map<string, { amount: number; count: number }>();
    const owedMap = new Map<string, { amount: number; count: number }>();
    const profileMap = new Map(profiles.map((p) => [p.id, p.name]));

    for (const t of transactions) {
      if ((t.scope || "project") !== "project" || t.type !== "expense" || !t.splits || t.splits.length === 0) continue;

      for (const s of t.splits) {
        if (s.profile_id === t.paid_by) continue;
        const settled = FinancialEngine.settledAmountForSplit(s.id, settlements);
        const outstanding = Math.max(0, (s.amount || 0) - settled);
        if (outstanding <= 0) continue;

        if (t.paid_by === currentUserId && s.profile_id !== currentUserId) {
          const entry = owedMap.get(s.profile_id) ?? { amount: 0, count: 0 };
          entry.amount += outstanding;
          entry.count++;
          owedMap.set(s.profile_id, entry);
        }
        if (s.profile_id === currentUserId && t.paid_by !== currentUserId) {
          const entry = oweMap.get(t.paid_by) ?? { amount: 0, count: 0 };
          entry.amount += outstanding;
          entry.count++;
          oweMap.set(t.paid_by, entry);
        }
      }
    }

    const toBalances = (map: Map<string, { amount: number; count: number }>): PersonBalance[] =>
      Array.from(map.entries())
        .map(([profileId, { amount, count }]) => ({
          profileId,
          profileName: profileMap.get(profileId) ?? "Teammate",
          amount: Math.round(amount * 100) / 100,
          splitCount: count,
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
      youOwe: toBalances(oweMap),
      owedToYou: toBalances(owedMap),
    };
  }

  /**
   * Every outstanding split where `debtorId` owes `creditorId` money — the
   * constituent transactions behind a net balance. Used by the Settle Up
   * confirmation screen so the user sees exactly what will be settled.
   */
  static getConstituentSplits(
    transactions: Transaction[],
    settlements: Settlement[],
    debtorId: string,
    creditorId: string,
  ): SettlementSplit[] {
    const results: SettlementSplit[] = [];

    for (const t of transactions) {
      if ((t.scope || "project") !== "project" || t.type !== "expense" || t.paid_by !== creditorId || !t.splits) continue;
      for (const s of t.splits) {
        if (s.profile_id !== debtorId || s.profile_id === t.paid_by) continue;
        const settled = FinancialEngine.settledAmountForSplit(s.id, settlements);
        const outstanding = Math.max(0, (s.amount || 0) - settled);
        if (outstanding <= 0) continue;
        results.push({ split: s, outstanding, transaction: t });
      }
    }

    return results;
  }

  /**
   * Personal finance summary for one user. Every field derives from the same
   * truth as the debt engine: split amounts minus confirmed, non-reversed
   * settlements. Only project-scope expenses participate in split math;
   * personal-scope transactions never create inter-person debt.
   */
  static calculatePersonalSummary(
    transactions: Transaction[],
    settlements: Settlement[],
    currentUserId: string,
  ): PersonalFinanceSummary {
    let paidByMe = 0;
    let forMe = 0;
    let owedToMe = 0;
    let iOwe = 0;

    for (const t of transactions) {
      if ((t.scope || "project") !== "project" || t.type !== "expense") continue;

      if (t.paid_by === currentUserId) {
        paidByMe += t.amount || 0;
      }

      if (!t.splits || t.splits.length === 0) continue;
      for (const s of t.splits) {
        // Responsibility accrues on the user's own share even when they paid:
        // fronting money does not erase consumption.
        if (s.profile_id === currentUserId) {
          forMe += s.amount || 0;
        }
        if (s.profile_id === t.paid_by) continue;
        const settled = FinancialEngine.settledAmountForSplit(s.id, settlements);
        const outstanding = Math.max(0, (s.amount || 0) - settled);
        if (s.profile_id === currentUserId) {
          if (t.paid_by !== currentUserId && outstanding > 0) {
            iOwe += outstanding;
          }
        } else if (t.paid_by === currentUserId && outstanding > 0) {
          owedToMe += outstanding;
        }
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    paidByMe = round(paidByMe);
    forMe = round(forMe);
    owedToMe = round(owedToMe);
    iOwe = round(iOwe);
    return { paidByMe, forMe, owedToMe, iOwe, netPosition: round(owedToMe - iOwe) };
  }

  /**
   * Venture-level summary. Transfers are record-only and position-neutral.
   */
  static calculateVentureSummary(transactions: Transaction[]): VentureSummary {
    let funding = 0;
    let income = 0;
    let expenses = 0;
    let transfers = 0;

    for (const t of transactions) {
      if ((t.scope || "project") !== "project") continue;
      if (t.type === "funding") funding += t.amount || 0;
      else if (t.type === "income") income += t.amount || 0;
      else if (t.type === "expense") expenses += t.amount || 0;
      else if (t.type === "transfer") transfers += t.amount || 0;
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      funding: round(funding),
      income: round(income),
      expenses: round(expenses),
      transfers: round(transfers),
      venturePosition: round(funding + income - expenses),
    };
  }

  /**
   * Per-project financial summary. Outstanding counts only splits whose
   * transaction belongs to this project. Contributors = distinct payers and
   * split members.
   */
  static calculateProjectSummary(
    transactions: Transaction[],
    settlements: Settlement[],
    projectId: string,
  ): ProjectFinanceSummary {
    let expenses = 0;
    let income = 0;
    let funding = 0;
    let outstanding = 0;
    const contributors = new Set<string>();

    for (const t of transactions) {
      if (t.project_id !== projectId || (t.scope || "project") !== "project") continue;
      if (t.type === "funding") funding += t.amount || 0;
      else if (t.type === "income") income += t.amount || 0;
      else if (t.type === "expense") {
        expenses += t.amount || 0;
        if (t.splits) {
          for (const s of t.splits) {
            if (s.profile_id === t.paid_by) continue;
            const settled = FinancialEngine.settledAmountForSplit(s.id, settlements);
            outstanding += Math.max(0, (s.amount || 0) - settled);
          }
        }
      }
      if (t.paid_by) contributors.add(t.paid_by);
      if (t.splits) {
        for (const s of t.splits) contributors.add(s.profile_id);
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      projectId,
      expenses: round(expenses),
      income: round(income),
      funding: round(funding),
      position: round(funding + income - expenses),
      outstanding: round(outstanding),
      contributorIds: Array.from(contributors),
    };
  }

  /**
   * Determine whether an expense category represents founder compensation.
   *
   * Foundry has NO dedicated `paid_to`/recipient field and no controlled enum
   * for compensation. Categories are free-text and user-editable. The seeded
   * categories contain no "Founder Salary" expense entry (the seeded "Salary"
   * category is type=income). This heuristic therefore matches common
   * compensation spellings case-insensitively so a user who enters "salary",
   * "draw", "withdrawal", "compensation", "payroll" or "stipend" (in any
   * casing) is classified as compensation rather than operating expense.
   *
   * This is a best-effort approximation, NOT a reliable accounting
   * classification. Accurate per-recipient compensation requires an explicit
   * recipient relationship (e.g. a `paid_to` column) which does not yet exist.
   */
  private static isFounderCompensation(category: string): boolean {
    const c = (category || "").trim().toLowerCase();
    return /(salary|compensation|withdrawal|withdraw|draw|payroll|stipend|founder pay)/.test(c);
  }

  /**
   * Derive RC10 venture financial analytics from existing transactions.
   * Personal transactions (scope === 'personal') are strictly excluded.
   * Settlements and debt transfers do NOT count as revenue or operating expenses.
   */
  static calculateAnalytics(
    transactions: Transaction[],
    projects: Project[],
    profiles: Profile[],
    timePeriod: "30d" | "3m" | "6m" | "12m" | "all" = "all"
  ): AnalyticsData {
    const profileMap = new Map(profiles.map((p) => [p.id, p.name]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    // Determine cutoff date for time period filter
    let cutoffDate: Date | null = null;
    if (timePeriod !== "all") {
      const days = timePeriod === "30d" ? 30 : timePeriod === "3m" ? 90 : timePeriod === "6m" ? 180 : 365;
      cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
    }

    // Filter project-scope transactions within timePeriod.
    // Deleted transactions (deleted_at IS NOT NULL) are strictly excluded.
    const validTx = transactions.filter((t) => {
      const isProjectScope = (t.scope || "project") === "project";
      if (!isProjectScope) return false;
      if (t.deleted_at) return false;

      if (cutoffDate) {
        const txDate = t.transaction_date ? new Date(t.transaction_date) : new Date();
        if (txDate < cutoffDate) return false;
      }
      return true;
    });

    // 1. Money In
    let revenue = 0;
    let founderFunding = 0;

    // 2. Money Out
    let operatingExpenses = 0;
    let founderCompensation = 0;

    // Category tracking for operating expenses
    const categoryTotals: Record<string, number> = {};

    // Project tracking
    const projRevMap: Record<string, number> = {};
    const projExpMap: Record<string, number> = {};

    // Founder contribution tracking
    const founderFundingMap: Record<string, number> = {};

    // Time-series monthly tracking: monthKey (YYYY-MM) -> { revenue, expenses, funding }
    const monthMap: Record<string, { label: string; date: string; revenue: number; expenses: number; funding: number }> = {};

    validTx.forEach((t) => {
      const txDate = t.transaction_date ? new Date(t.transaction_date) : new Date();
      const monthKey = `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, "0")}`;
      const monthLabel = txDate.toLocaleDateString("en-US", { month: "short", year: "numeric" });

      if (!monthMap[monthKey]) {
        monthMap[monthKey] = { label: monthLabel, date: monthKey, revenue: 0, expenses: 0, funding: 0 };
      }

      if (t.type === "income") {
        revenue += t.amount;
        monthMap[monthKey].revenue += t.amount;

        const pId = t.project_id || "unassigned";
        projRevMap[pId] = (projRevMap[pId] || 0) + t.amount;
      } else if (t.type === "funding") {
        founderFunding += t.amount;
        monthMap[monthKey].funding += t.amount;

        const payerId = t.paid_by;
        founderFundingMap[payerId] = (founderFundingMap[payerId] || 0) + t.amount;
      } else if (t.type === "expense") {
        const isComp = FinancialEngine.isFounderCompensation(t.category);

        if (isComp) {
          founderCompensation += t.amount;
        } else {
          operatingExpenses += t.amount;
          categoryTotals[t.category || "General"] = (categoryTotals[t.category || "General"] || 0) + t.amount;
        }

        monthMap[monthKey].expenses += t.amount;

        const pId = t.project_id || "unassigned";
        projExpMap[pId] = (projExpMap[pId] || 0) + t.amount;
      }
    });

    const moneyIn = { revenue, founderFunding, total: revenue + founderFunding };
    const moneyOut = { operatingExpenses, founderCompensation, total: operatingExpenses + founderCompensation };

    // 3. Category breakdown
    const totalExp = operatingExpenses || 1;
    const categoryBreakdown = Object.entries(categoryTotals)
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: Math.round((amount / totalExp) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);

    // 4. Project performance
    const projectPerformance: AnalyticsData["projectPerformance"] = [];
    projects.forEach((p) => {
      const pRev = projRevMap[p.id] || 0;
      const pExp = projExpMap[p.id] || 0;
      projectPerformance.push({
        projectId: p.id,
        projectName: p.name,
        emoji: p.emoji,
        color: p.color,
        revenue: pRev,
        expenses: pExp,
        netResult: pRev - pExp,
      });
    });

    // Unassigned project if present
    if (projRevMap["unassigned"] || projExpMap["unassigned"]) {
      const uRev = projRevMap["unassigned"] || 0;
      const uExp = projExpMap["unassigned"] || 0;
      projectPerformance.push({
        projectId: "unassigned",
        projectName: "General Venture (Unassigned)",
        emoji: "🌐",
        color: "#64748b",
        revenue: uRev,
        expenses: uExp,
        netResult: uRev - uExp,
      });
    }

    projectPerformance.sort((a: AnalyticsProjectPerformance, b: AnalyticsProjectPerformance) => b.revenue + b.expenses - (a.revenue + a.expenses));

    // 5. Founder contributions
    const totalFundingAmount = founderFunding || 1;
    const founderContributions = Object.entries(founderFundingMap)
      .map(([profileId, amount]) => ({
        profileId,
        profileName: profileMap.get(profileId) || "Co-founder",
        amount,
        percentage: Math.round((amount / totalFundingAmount) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);

    // 6. Time series sorted chronologically
    const timeSeries = Object.values(monthMap).sort((a, b) => a.date.localeCompare(b.date));

    return {
      moneyIn,
      moneyOut,
      categoryBreakdown,
      projectPerformance,
      founderContributions,
      timeSeries,
    };
  }
}
