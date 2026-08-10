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
