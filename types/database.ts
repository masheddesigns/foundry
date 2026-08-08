export type TransactionType = "income" | "expense" | "funding" | "transfer";
export type SyncState = "synced" | "pending_sync" | "offline" | "sync_failed";

export interface Profile {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  created_at?: string;
}

export interface Project {
  id: string;
  name: string;
  emoji: string;
  color: string;
  is_active: boolean;
  organization_id?: string;
  created_at?: string;
}

export interface TransactionSplit {
  id?: string;
  transaction_id?: string;
  profile_id: string;
  profile_name?: string;
  amount: number;
  percentage?: number;
  is_settled?: boolean;
  created_at?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  project_id: string | null;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  paid_by: string;
  splits: TransactionSplit[];
  payment_method: string;
  receipt?: string | null;
  sync_state: SyncState;
  transaction_date: string;
  created_by: string;
  created_at?: string;
}

export interface Attachment {
  id: string;
  transaction_id: string;
  file_url: string;
  file_name: string;
  size: number;
  created_at?: string;
}

export interface DebtOwed {
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  amount: number;
}
