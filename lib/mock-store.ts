import { Profile, Project, Transaction, DebtOwed, DashboardMetrics, ProductCostSummary } from "@/types";
import { FinancialEngine } from "./financial-engine";

const INITIAL_PROFILES: Profile[] = [
  {
    id: "usr_1",
    name: "Alex Founder",
    email: "alex@foundry.app",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
  {
    id: "usr_2",
    name: "Sam Partner",
    email: "sam@foundry.app",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
  {
    id: "usr_3",
    name: "Jordan Dev",
    email: "jordan@foundry.app",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
];

const INITIAL_PROJECTS: Project[] = [
  {
    id: "proj_1",
    name: "DailyUsable",
    emoji: "⚡",
    color: "#3b82f6",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_2",
    name: "SpendX",
    emoji: "💳",
    color: "#10b981",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_3",
    name: "EpisodeX",
    emoji: "🎬",
    color: "#8b5cf6",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_4",
    name: "Viper Riders",
    emoji: "🏍️",
    color: "#f59e0b",
    is_active: true,
    created_at: new Date().toISOString(),
  },
];

const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: "tx_1",
    type: "funding",
    project_id: "proj_1",
    amount: 50000,
    currency: "USD",
    category: "Angel Investment",
    description: "Pre-seed funding check from Tech Ventures",
    paid_by: "usr_1",
    splits: [],
    payment_method: "wire",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 5).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    id: "tx_2",
    type: "expense",
    project_id: "proj_1",
    amount: 2400,
    currency: "USD",
    category: "Cloud Infrastructure",
    description: "Vercel Enterprise & AWS Annual Server Billing",
    paid_by: "usr_1",
    splits: [
      { id: "s_1", transaction_id: "tx_2", profile_id: "usr_1", amount: 1200, is_settled: true },
      { id: "s_2", transaction_id: "tx_2", profile_id: "usr_2", amount: 1200, is_settled: false },
    ],
    payment_method: "card",
    receipt: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 3).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: "tx_3",
    type: "expense",
    project_id: "proj_4",
    amount: 850,
    currency: "USD",
    category: "Software Subscriptions",
    description: "Figma Teams & Cursor AI annual licenses",
    paid_by: "usr_2",
    splits: [
      { id: "s_3", transaction_id: "tx_3", profile_id: "usr_1", amount: 425, is_settled: false },
      { id: "s_4", transaction_id: "tx_3", profile_id: "usr_2", amount: 425, is_settled: true },
    ],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 2).toISOString(),
    created_by: "usr_2",
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: "tx_4",
    type: "income",
    project_id: "proj_2",
    amount: 3200,
    currency: "USD",
    category: "SaaS Subscriptions",
    description: "Stripe Monthly Payout for SpendX Pro Subscribers",
    paid_by: "usr_1",
    splits: [],
    payment_method: "stripe",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 1).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    id: "tx_5",
    type: "expense",
    project_id: "proj_3",
    amount: 600,
    currency: "USD",
    category: "Marketing & Ads",
    description: "Meta Ads campaign for EpisodeX launch",
    paid_by: "usr_1",
    splits: [
      { id: "s_5", transaction_id: "tx_5", profile_id: "usr_1", amount: 200, is_settled: true },
      { id: "s_6", transaction_id: "tx_5", profile_id: "usr_2", amount: 200, is_settled: false },
      { id: "s_7", transaction_id: "tx_5", profile_id: "usr_3", amount: 200, is_settled: false },
    ],
    payment_method: "card",
    sync_state: "pending_sync",
    transaction_date: new Date().toISOString(),
    created_by: "usr_1",
    created_at: new Date().toISOString(),
  },
];

const STORAGE_KEYS = {
  PROFILES: "foundry_profiles",
  PROJECTS: "foundry_projects",
  TRANSACTIONS: "foundry_transactions",
};

export class MockStore {
  private static isClient(): boolean {
    return typeof window !== "undefined";
  }

  static getProfiles(): Profile[] {
    if (!this.isClient()) return INITIAL_PROFILES;
    const stored = localStorage.getItem(STORAGE_KEYS.PROFILES);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(INITIAL_PROFILES));
      return INITIAL_PROFILES;
    }
    return JSON.parse(stored);
  }

  static getProjects(): Project[] {
    if (!this.isClient()) return INITIAL_PROJECTS;
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(INITIAL_PROJECTS));
      return INITIAL_PROJECTS;
    }
    return JSON.parse(stored);
  }

  static addProject(project: Omit<Project, "id" | "created_at">): Project {
    const projects = this.getProjects();
    const newProject: Project = {
      ...project,
      id: `proj_${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    projects.unshift(newProject);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    }
    return newProject;
  }

  static getTransactions(): Transaction[] {
    if (!this.isClient()) return INITIAL_TRANSACTIONS;
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
      return INITIAL_TRANSACTIONS;
    }
    return JSON.parse(stored);
  }

  static addTransaction(tx: Omit<Transaction, "id" | "created_at">): Transaction {
    const transactions = this.getTransactions();
    const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

    const newTx: Transaction = {
      ...tx,
      id: `tx_${Date.now()}`,
      sync_state: tx.sync_state || (isOnline ? "synced" : "offline"),
      splits: tx.splits.map((s, i) => ({
        ...s,
        id: s.id || `s_${Date.now()}_${i}`,
      })),
      created_at: new Date().toISOString(),
    };

    transactions.unshift(newTx);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    }
    return newTx;
  }

  static deleteTransaction(id: string): void {
    let transactions = this.getTransactions();
    transactions = transactions.filter((t) => t.id !== id);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    }
  }

  static calculateMetrics(): DashboardMetrics {
    return FinancialEngine.calculateMetrics(this.getTransactions());
  }

  static calculateDebts(): DebtOwed[] {
    return FinancialEngine.calculateDebts(this.getTransactions(), this.getProfiles());
  }

  static calculateProductCosts(): ProductCostSummary[] {
    return FinancialEngine.calculateProductCosts(this.getTransactions(), this.getProjects());
  }
}
