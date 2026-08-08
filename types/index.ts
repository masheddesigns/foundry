export * from "./database";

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
