export type TransactionType = "income" | "expense" | "funding" | "transfer";
export type SplitMode = "equal" | "percentage" | "shares" | "exact";
export type SplitType = "amount" | "percentage" | "shares";
export type SyncState = "synced" | "pending_sync" | "offline" | "sync_failed";
export type OrgRole = "owner" | "admin" | "member" | "viewer";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type CalendarSyncStatus = "synced" | "pending_sync" | "not_synced" | "sync_error";
export type CalendarViewMode = "month" | "week" | "agenda";
export type ExportType = "zoho_csv" | "standard_csv" | "excel" | "pdf" | "founder_settlements";
export type SettlementMethod = "upi" | "cash" | "bank" | "other";
export type SettlementStatus = "pending" | "confirmed" | "failed";

export interface Profile {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  phone?: string;
  upi_id?: string;
  created_at?: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logo_url?: string;
  currency?: string;
  created_by: string;
  created_at?: string;
  updated_at?: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  user_avatar?: string;
  upi_id?: string;
  role: OrgRole;
  status: "active" | "pending";
  joined_at?: string;
  created_at?: string;
}

export interface OrganizationInvite {
  id: string;
  organization_id: string;
  organization_name?: string;
  email: string;
  role: OrgRole;
  token: string;
  expires_at: string;
  invited_by: string;
  accepted_at?: string;
  revoked_at?: string;
  created_at?: string;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  emoji: string;
  color: string;
  is_active: boolean;
  is_archived?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  organization_id: string;
  name: string;
  type: TransactionType;
  icon?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface TransactionSplit {
  id?: string;
  transaction_id?: string;
  profile_id: string;
  profile_name?: string;
  amount: number;
  percentage?: number;
  shares?: number;
  split_type?: SplitType;
  is_settled?: boolean;
  settled_amount?: number;
  outstanding?: number;
  created_at?: string;
}

export interface Transaction {
  id: string;
  organization_id: string;
  type: TransactionType;
  scope?: "personal" | "project";
  project_id: string | null;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  paid_by: string;
  split_mode?: SplitMode;
  splits: TransactionSplit[];
  payment_method: string;
  receipt?: string | null;
  sync_state: SyncState;
  transaction_date: string;
  created_by: string;
  updated_by?: string;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AccountMapping {
  id?: string;
  organization_id: string;
  category: string;
  zoho_account: string;
  payment_method?: string;
  zoho_payment_account?: string;
  created_at?: string;
}

export interface ExportBatch {
  id: string;
  organization_id: string;
  export_type: ExportType;
  record_count: number;
  total_amount: number;
  downloaded_by: string;
  downloaded_by_name?: string;
  created_at: string;
}

export interface ZohoExportOptions {
  startDate?: string;
  endDate?: string;
  projectId?: string;
  paidBy?: string;
  recordTypes: TransactionType[];
}

export interface FounderSettlementSummary {
  profileId: string;
  profileName: string;
  totalPaid: number;
  fairShare: number;
  netSettlement: number;
  status: "creditor" | "debtor" | "settled";
}

export interface ProjectNote {
  id: string;
  organization_id: string;
  project_id: string;
  author_id: string;
  author_name?: string;
  title: string;
  content: string;
  updated_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface Task {
  id: string;
  organization_id: string;
  project_id: string;
  parent_task_id: string | null;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  assignee_name?: string;
  created_by: string;
  updated_by?: string;
  due_date?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at?: string;
  subtasks?: Task[];
  subtask_count?: number;
  subtasks_done?: number;
}

export interface CalendarEvent {
  id: string;
  organization_id: string;
  project_id?: string | null;
  task_id?: string | null;
  created_by: string;
  updated_by?: string;
  title: string;
  description?: string | null;
  start_at: string;
  end_at: string;
  timezone?: string;
  location?: string | null;
  google_calendar_id?: string | null;
  google_event_id?: string | null;
  sync_status: CalendarSyncStatus;
  created_at: string;
  updated_at?: string;
}

export interface CalendarIntegration {
  id: string;
  user_id: string;
  provider: "google";
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: string | null;
  is_connected: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ActivityItem {
  id: string;
  organization_id: string;
  project_id?: string | null;
  actor_id: string;
  actor_name?: string;
  type: string;
  description: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface Attachment {
  id: string;
  organization_id?: string;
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

export interface Settlement {
  id: string;
  organization_id: string;
  transaction_id: string;
  split_id: string;
  payer_user_id: string;
  payee_user_id: string;
  payer_name?: string;
  payee_name?: string;
  amount: number;
  method: SettlementMethod;
  upi_txn_ref?: string | null;
  status: SettlementStatus;
  marked_by: string;
  marked_by_name?: string;
  marked_at: string;
  note?: string | null;
  reversed_at?: string | null;
  reversed_by?: string | null;
  reversal_note?: string | null;
  created_at: string;
}
