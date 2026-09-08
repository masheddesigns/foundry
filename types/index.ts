export * from "./database";
import type { TransactionSplit, Transaction } from "./database";

export interface DashboardMetrics {
  availableCash: number;
  totalIncome: number;
  totalExpense: number;
  totalFunding: number;
  totalTransfers: number;
  pendingSplitTotal: number;
  monthlyBurnRate: number;
}

/**
 * Personal finance summary for one user within an organization.
 * All money fields are derived from the same underlying truth as the
 * debt engine (split amounts minus confirmed, non-reversed settlements).
 *
 * - paidByMe: project-scope expense amounts fronted by the user.
 * - forMe: the user's own split shares across project-scope expenses
 *   (financial responsibility, regardless of who paid).
 * - owedToMe: outstanding amounts others owe the user.
 * - iOwe: outstanding amounts the user owes others.
 * - netPosition: owedToMe - iOwe. Positive means the user is a net creditor.
 */
export interface PersonalFinanceSummary {
  paidByMe: number;
  forMe: number;
  owedToMe: number;
  iOwe: number;
  netPosition: number;
}

/**
 * Venture-level summary. Transfers are record-only and position-neutral:
 * moving money between accounts does not create or destroy venture value,
 * so venturePosition = funding + income - expenses (transfers excluded).
 */
export interface VentureSummary {
  funding: number;
  income: number;
  expenses: number;
  transfers: number;
  venturePosition: number;
}

/**
 * Per-project financial summary, derived from the project's transactions.
 * outstanding = unsettled split remainder within the project.
 */
export interface ProjectFinanceSummary {
  projectId: string;
  expenses: number;
  income: number;
  funding: number;
  position: number;
  outstanding: number;
  contributorIds: string[];
}

export interface ProductCostSummary {
  projectId: string;
  projectName: string;
  emoji: string;
  color: string;
  totalExpense: number;
  percentage: number;
}

export interface PersonBalance {
  profileId: string;
  profileName: string;
  amount: number;
  splitCount: number;
}

export interface UserBalances {
  youOwe: PersonBalance[];
  owedToYou: PersonBalance[];
}

export interface SettlementSplit {
  split: TransactionSplit;
  outstanding: number;
  transaction: Transaction;
}

export interface AnalyticsCategoryBreakdown {
  category: string;
  amount: number;
  percentage: number;
}

export interface AnalyticsProjectPerformance {
  projectId: string;
  projectName: string;
  emoji: string;
  color: string;
  revenue: number;
  expenses: number;
  netResult: number;
}

export interface AnalyticsFounderContribution {
  profileId: string;
  profileName: string;
  amount: number;
  percentage: number;
}

export interface AnalyticsTimeSeriesPoint {
  label: string;
  date: string;
  revenue: number;
  expenses: number;
  funding: number;
}

export interface AnalyticsData {
  moneyIn: {
    revenue: number;
    founderFunding: number;
    total: number;
  };
  moneyOut: {
    operatingExpenses: number;
    founderCompensation: number;
    total: number;
  };
  categoryBreakdown: AnalyticsCategoryBreakdown[];
  projectPerformance: AnalyticsProjectPerformance[];
  founderContributions: AnalyticsFounderContribution[];
  timeSeries: AnalyticsTimeSeriesPoint[];
}
