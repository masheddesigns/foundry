import type {
  ActivityItem,
  CalendarEvent,
  CalendarSyncStatus,
  ExportBatch,
  ExportType,
  OrgRole,
  Organization,
  OrganizationInvite,
  OrganizationMember,
  Profile,
  Project,
  ProjectNote,
  Settlement,
  SettlementMethod,
  SettlementStatus,
  Task,
  Transaction,
  TransactionSplit,
  TransactionType,
  SplitMode,
  AccountMapping,
  Category,
} from "@/types";
import { toNumber } from "./errors";

// ─── Row → domain mappers ────────────────────────────────────────────────────

export function mapProfile(row: any): Profile {
  return {
    id: row.id,
    name: row.name ?? "",
    email: row.email ?? "",
    avatar: row.avatar ?? undefined,
    phone: row.phone ?? undefined,
    upi_id: row.upi_id ?? undefined,
    created_at: row.created_at,
  };
}

export function mapOrganization(row: any): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? undefined,
    logo_url: row.logo_url ?? undefined,
    currency: row.currency ?? "INR",
    created_by: row.created_by ?? "",
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapMember(row: any): OrganizationMember {
  return {
    id: row.id,
    organization_id: row.organization_id,
    user_id: row.user_id,
    user_name: row.profile?.name ?? "Team Member",
    user_email: row.profile?.email ?? "",
    user_avatar: row.profile?.avatar ?? `https://api.dicebear.com/7.x/avataaars/svg?seed=${row.user_id}`,
    upi_id: row.profile?.upi_id ?? undefined,
    role: row.role as OrgRole,
    status: row.status ?? "active",
    joined_at: row.joined_at,
    created_at: row.created_at,
  };
}

export function mapProject(row: any): Project {
  return {
    id: row.id,
    organization_id: row.organization_id,
    name: row.name,
    emoji: row.emoji ?? "🚀",
    color: row.color ?? "#3b82f6",
    is_active: row.is_active ?? true,
    is_archived: row.is_archived ?? false,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapSplit(row: any): TransactionSplit {
  return {
    id: row.id,
    transaction_id: row.transaction_id,
    profile_id: row.profile_id,
    profile_name: row.profile?.name ?? undefined,
    amount: toNumber(row.amount),
    percentage: row.percentage === null || row.percentage === undefined ? undefined : toNumber(row.percentage),
    shares: row.shares ?? undefined,
    split_type: row.split_type ?? undefined,
    is_settled: row.is_settled ?? false,
    settled_amount: toNumber(row.settled_amount) || undefined,
    outstanding: toNumber(row.outstanding) || undefined,
    created_at: row.created_at,
  };
}

export function mapTransaction(row: any, splits: TransactionSplit[] = []): Transaction {
  return {
    id: row.id,
    organization_id: row.organization_id,
    type: row.type as TransactionType,
    scope: row.scope ?? undefined,
    project_id: row.project_id ?? null,
    amount: toNumber(row.amount),
    currency: row.currency ?? "INR",
    category: row.category,
    description: row.description ?? null,
    paid_by: row.paid_by ?? "",
    split_mode: row.split_mode ?? undefined,
    splits,
    payment_method: row.payment_method ?? "card",
    receipt: row.receipt ?? null,
    sync_state: row.sync_state ?? "synced",
    transaction_date: row.transaction_date,
    created_by: row.created_by ?? "",
    updated_by: row.updated_by ?? undefined,
    deleted_at: row.deleted_at ?? null,
    deleted_by: row.deleted_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapNote(row: any): ProjectNote {
  return {
    id: row.id,
    organization_id: row.organization_id,
    project_id: row.project_id,
    author_id: row.author_id,
    author_name: row.author?.name ?? undefined,
    title: row.title,
    content: row.content ?? "",
    updated_by: row.updated_by ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapTask(row: any, subtasks: Task[] = []): Task {
  return {
    id: row.id,
    organization_id: row.organization_id,
    project_id: row.project_id,
    parent_task_id: row.parent_task_id ?? null,
    title: row.title,
    description: row.description ?? null,
    status: row.status ?? "todo",
    priority: row.priority ?? "medium",
    assignee_id: row.assignee_id ?? null,
    assignee_name: row.assignee?.name ?? undefined,
    created_by: row.created_by ?? "",
    updated_by: row.updated_by ?? undefined,
    due_date: row.due_date ?? null,
    completed_at: row.completed_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    subtasks,
  };
}

export function mapEvent(row: any): CalendarEvent {
  return {
    id: row.id,
    organization_id: row.organization_id,
    project_id: row.project_id ?? null,
    task_id: row.task_id ?? null,
    created_by: row.created_by ?? "",
    updated_by: row.updated_by ?? undefined,
    title: row.title,
    description: row.description ?? null,
    start_at: row.start_at,
    end_at: row.end_at,
    timezone: row.timezone ?? "UTC",
    location: row.location ?? null,
    google_calendar_id: row.google_calendar_id ?? null,
    google_event_id: row.google_event_id ?? null,
    sync_status: (row.sync_status ?? "not_synced") as CalendarSyncStatus,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapInvite(row: any): OrganizationInvite {
  return {
    id: row.id,
    organization_id: row.organization_id,
    organization_name: row.organization_name,
    email: row.email ?? "",
    role: row.role as OrgRole,
    token: row.token,
    expires_at: row.expires_at,
    invited_by: row.invited_by ?? "",
    accepted_at: row.accepted_at ?? undefined,
    revoked_at: row.revoked_at ?? undefined,
    created_at: row.created_at,
  };
}

export function mapExportBatch(row: any): ExportBatch {
  return {
    id: row.id,
    organization_id: row.organization_id,
    export_type: row.export_type as ExportType,
    record_count: toNumber(row.record_count),
    total_amount: toNumber(row.total_amount),
    downloaded_by: row.downloaded_by ?? "",
    downloaded_by_name: row.profile?.name ?? undefined,
    created_at: row.created_at,
  };
}

export function mapActivity(row: any): ActivityItem {
  return {
    id: row.id,
    organization_id: row.organization_id,
    project_id: row.project_id ?? null,
    actor_id: row.actor_id ?? "",
    actor_name: row.actor?.name ?? undefined,
    type: row.type,
    description: row.description,
    metadata: row.metadata ?? {},
    created_at: row.created_at,
  };
}
