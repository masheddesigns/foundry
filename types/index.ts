export * from "./database";
import type { TransactionSplit, Transaction } from "./database";

export interface DashboardMetrics {
  availableCash: number;
  totalIncome: number;
  totalExpense: number;
  totalFunding: number;
  pendingSplitTotal: number;
  monthlyBurnRate: number;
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
