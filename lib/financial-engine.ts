import { Transaction, Project, Profile, DebtOwed, DashboardMetrics, ProductCostSummary, FounderSettlementSummary, Settlement, PersonBalance, UserBalances, SettlementSplit } from "@/types";

export class FinancialEngine {
  /**
   * Confirmed settlement amount recorded against a split.
   */
  private static settledAmountForSplit(splitId: string | undefined, settlements: Settlement[]): number {
    if (!splitId) return 0;
    return settlements
      .filter((s) => s.split_id === splitId && s.status === "confirmed")
      .reduce((sum, s) => sum + (s.amount || 0), 0);
  }
  /**
   * Calculate Available Cash: Funding + Income - Expense
   */
  static calculateAvailableCash(transactions: Transaction[]): number {
    let funding = 0;
    let income = 0;
    let expense = 0;

    transactions.forEach((t) => {
      if (t.type === "funding") funding += t.amount;
      if (t.type === "income") income += t.amount;
      if (t.type === "expense") expense += t.amount;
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
      pendingSplitTotal,
      monthlyBurnRate: expensesThisMonth || totalExpense,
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
      if (t.type === "expense" && t.paid_by && t.splits && t.splits.length > 0) {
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
      }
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
      if (t.type !== "expense" || t.paid_by !== creditorId || !t.splits) continue;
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
}
