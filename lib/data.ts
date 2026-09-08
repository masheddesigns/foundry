// ============================================================================
// lib/data.ts — FOUNDRY DATA ACCESS LAYER (Supabase-only)
//
// The single place the app reads from and writes to Supabase. The legacy
// in-memory store and sync layer are gone; there is no localStorage fallback:
// every read/write here talks directly to Postgres through the anon-key
// client, with row-level security doing the authorization.
//
// Business rules enforced in this module (mirrored server-side by RPCs in
// supabase/schema.sql):
//   * Ownership = organization_members.role = 'owner'. Never created_by.
//   * Invites grant member/viewer only, never owner/admin.
//   * All ids are Postgres uuids; anything else is a programming error.
//
// Errors: every failure throws a typed FoundryError. Nothing is swallowed.
// ============================================================================

import { supabase } from "./supabase-client";
import type { User } from "@supabase/supabase-js";
import type {
  ActivityItem,
  CalendarEvent,
  CalendarIntegration,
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

// ─── Typed errors ─────────────────────────────────────────────────────────────

export type FoundryErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "VALIDATION"
  | "NETWORK"
  | "DATABASE";

export class FoundryError extends Error {
  readonly code: FoundryErrorCode;

  constructor(code: FoundryErrorCode, message: string) {
    super(message);
    this.name = "FoundryError";
    this.code = code;
  }
}

function toFoundryError(error: unknown, fallback = "Database error"): FoundryError {
  if (error instanceof FoundryError) return error;

  const err = error as { code?: string; message?: string; hint?: string } | null;
  const message = err?.message || fallback;

  if (message.includes("Failed to fetch") || message.includes("load failed") || message.includes("NetworkError")) {
    return new FoundryError("NETWORK", "Network error: could not reach Supabase. Check your connection.");
  }
  switch (err?.code) {
    case "PGRST116":
      return new FoundryError("NOT_FOUND", "No matching record found.");
    case "P0001":
      return new FoundryError("VALIDATION", message);
    case "42501":
      return new FoundryError("FORBIDDEN", message || "You don't have permission to do that.");
    case "23505":
      return new FoundryError("CONFLICT", message || "A record with the same key already exists.");
    default:
      return new FoundryError("DATABASE", message);
  }
}

function requireUuid(value: string | null | undefined, label: string): string {
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!value || !uuidRe.test(value)) {
    throw new FoundryError("VALIDATION", `Invalid ${label}: expected a UUID, received "${value}".`);
  }
  return value;
}

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0) || 0;
}

// ─── Row → domain mappers ────────────────────────────────────────────────────

function mapProfile(row: any): Profile {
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

function mapOrganization(row: any): Organization {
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

function mapMember(row: any): OrganizationMember {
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

function mapProject(row: any): Project {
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

function mapSplit(row: any): TransactionSplit {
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

function mapTransaction(row: any, splits: TransactionSplit[] = []): Transaction {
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

function mapNote(row: any): ProjectNote {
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

function mapTask(row: any, subtasks: Task[] = []): Task {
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

function mapEvent(row: any): CalendarEvent {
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

function mapInvite(row: any): OrganizationInvite {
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

function mapExportBatch(row: any): ExportBatch {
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

function mapActivity(row: any): ActivityItem {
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

// ─── Auth / session ──────────────────────────────────────────────────────────

export async function getCurrentUser(): Promise<User> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw toFoundryError(error);
  if (!data.user) {
    throw new FoundryError("UNAUTHENTICATED", "You are not signed in.");
  }
  return data.user;
}

export async function getSessionUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw toFoundryError(error);
  return data.session?.user ?? null;
}

export async function ensureProfile(user: User): Promise<Profile> {
  const { data: existing, error: selectError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (selectError) throw toFoundryError(selectError, "Failed to load your profile.");
  if (existing) return mapProfile(existing);

  const email = user.email ?? "";
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (email ? email.split("@")[0] : "New Founder");
  const avatar =
    user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`;

  const { data: inserted, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: user.id, name, email, avatar }, { onConflict: "id" })
    .select("*")
    .single();
  if (insertError) throw toFoundryError(insertError, "Failed to create your profile.");
  return mapProfile(inserted);
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", requireUuid(userId, "profile id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load profile.");
  return data ? mapProfile(data) : null;
}

export async function updateProfileName(userId: string, name: string): Promise<Profile> {
  const trimmed = name.trim();
  if (!trimmed) throw new FoundryError("VALIDATION", "Name cannot be empty.");
  const { data, error } = await supabase
    .from("profiles")
    .update({ name: trimmed })
    .eq("id", requireUuid(userId, "profile id"))
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to update your name.");
  return mapProfile(data);
}

// ─── Organizations ───────────────────────────────────────────────────────────

export interface OrgMembership {
  organization: Organization;
  role: OrgRole;
}

export async function getMyOrganizations(userId?: string): Promise<OrgMembership[]> {
  const uid = userId ?? (await getCurrentUser()).id;
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organization:organizations(*)")
    .eq("user_id", requireUuid(uid, "user id"))
    .eq("status", "active");
  if (error) throw toFoundryError(error, "Failed to load your organizations.");

  const memberships: OrgMembership[] = [];
  for (const row of data ?? []) {
    if (row.organization) {
      memberships.push({ organization: mapOrganization(row.organization), role: row.role as OrgRole });
    }
  }
  return memberships;
}

export async function getOrganization(orgId: string): Promise<Organization> {
  const { data, error } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", requireUuid(orgId, "organization id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load organization.");
  if (!data) throw new FoundryError("NOT_FOUND", "Organization not found or you are not a member.");
  return mapOrganization(data);
}

export interface CreateOrganizationInput {
  name: string;
  description?: string;
  currency?: string;
}

export async function createOrganization(input: CreateOrganizationInput): Promise<Organization> {
  const { data: orgId, error } = await supabase.rpc("create_organization_with_owner", {
    p_name: input.name.trim(),
    p_description: input.description?.trim() || null,
    p_currency: input.currency || "INR",
  });
  if (error) throw toFoundryError(error, "Failed to create organization.");
  if (!orgId) throw new FoundryError("DATABASE", "Create organization returned no id.");
  return getOrganization(orgId);
}

export interface UpdateOrganizationInput {
  name?: string;
  description?: string;
  currency?: string;
}

export async function updateOrganization(orgId: string, input: UpdateOrganizationInput): Promise<void> {
  const { error } = await supabase.rpc("update_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_name: input.name?.trim() || null,
    p_description: input.description === undefined ? null : input.description.trim(),
    p_currency: input.currency || null,
  });
  if (error) throw toFoundryError(error, "Failed to update organization.");
}

export async function deleteOrganization(orgId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to delete organization.");
}

// ─── Members ─────────────────────────────────────────────────────────────────

export async function getOrgMembers(orgId: string): Promise<OrganizationMember[]> {
  const { data, error } = await supabase
    .from("organization_members")
    .select(
      "id, organization_id, user_id, role, status, joined_at, created_at, " +
        "profile:profiles!organization_members_user_id_fkey(id, name, email, avatar, upi_id)"
    )
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .eq("status", "active")
    .order("joined_at", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load members.");
  return (data ?? []).map(mapMember);
}

export async function updateMemberRole(orgId: string, userId: string, role: OrgRole): Promise<void> {
  const { error } = await supabase.rpc("update_org_member_role", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_target_user_id: requireUuid(userId, "user id"),
    p_new_role: role,
  });
  if (error) throw toFoundryError(error, "Failed to update member role.");
}

export async function removeMember(orgId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_org_member", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_target_user_id: requireUuid(userId, "user id"),
  });
  if (error) throw toFoundryError(error, "Failed to remove member.");
}

export async function leaveOrganization(orgId: string): Promise<void> {
  const { error } = await supabase.rpc("leave_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to leave organization.");
}

// ─── Invitations ─────────────────────────────────────────────────────────────

export async function createInvite(orgId: string, email: string, role: OrgRole): Promise<string> {
  if (role === "owner" || role === "admin") {
    throw new FoundryError("VALIDATION", "Invitations can only grant member or viewer roles.");
  }
  const { data: token, error } = await supabase.rpc("create_organization_invite", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw toFoundryError(error, "Failed to create invitation.");
  return String(token ?? "");
}

export interface PublicInviteInfo {
  id: string;
  organization_id: string;
  email: string;
  role: OrgRole;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  invited_by: string | null;
  created_at: string;
  organization_name: string;
  organization_currency: string | null;
}

export async function getInviteByToken(token: string): Promise<PublicInviteInfo | null> {
  const { data, error } = await supabase.rpc("get_invite_by_token", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to load invitation.");
  return (data as PublicInviteInfo | null) ?? null;
}

export interface AcceptInviteResult {
  success: boolean;
  organization_id?: string;
  role?: OrgRole;
  error?: string;
}

export async function acceptInvite(token: string): Promise<AcceptInviteResult> {
  const { data, error } = await supabase.rpc("accept_organization_invite", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to accept invitation.");
  const result = (data ?? {}) as AcceptInviteResult;
  if (result.success === false) {
    throw new FoundryError("VALIDATION", result.error || "Invitation could not be accepted.");
  }
  return result;
}

export async function revokeInvite(token: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_organization_invite", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to revoke invitation.");
}

export async function getOrgInvites(orgId: string): Promise<OrganizationInvite[]> {
  const { data, error } = await supabase
    .from("organization_invites")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load invitations.");
  return (data ?? []).map(mapInvite);
}

// ─── Projects ────────────────────────────────────────────────────────────────

export interface CreateProjectInput {
  name: string;
  emoji?: string;
  color?: string;
  is_active?: boolean;
  is_archived?: boolean;
}

export async function getProjects(orgId: string, includeArchived = true): Promise<Project[]> {
  let query = supabase
    .from("projects")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("created_at", { ascending: true });
  if (!includeArchived) {
    query = query.eq("is_archived", false);
  }
  const { data, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load projects.");
  return (data ?? []).map(mapProject);
}

export async function createProject(orgId: string, input: CreateProjectInput): Promise<Project> {
  if (!input.name.trim()) throw new FoundryError("VALIDATION", "Project name is required.");
  const { data, error } = await supabase
    .from("projects")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      name: input.name.trim(),
      emoji: input.emoji || "🚀",
      color: input.color || "#3b82f6",
      is_active: input.is_active ?? true,
      is_archived: input.is_archived ?? false,
    })
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to create project.");
  return mapProject(data);
}

export interface UpdateProjectInput {
  name?: string;
  emoji?: string;
  color?: string;
  is_active?: boolean;
  is_archived?: boolean;
}

export async function updateProject(projectId: string, input: UpdateProjectInput): Promise<Project> {
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.emoji !== undefined) updates.emoji = input.emoji;
  if (input.color !== undefined) updates.color = input.color;
  if (input.is_active !== undefined) updates.is_active = input.is_active;
  if (input.is_archived !== undefined) updates.is_archived = input.is_archived;
  if (Object.keys(updates).length === 0) {
    throw new FoundryError("VALIDATION", "Nothing to update.");
  }
  const { data, error } = await supabase
    .from("projects")
    .update(updates)
    .eq("id", requireUuid(projectId, "project id"))
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to update project.");
  return mapProject(data);
}

export async function archiveProject(projectId: string): Promise<Project> {
  return updateProject(projectId, { is_archived: true, is_active: false });
}

export async function restoreProject(projectId: string): Promise<Project> {
  return updateProject(projectId, { is_archived: false, is_active: true });
}

export async function deleteProject(projectId: string): Promise<void> {
  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", requireUuid(projectId, "project id"));
  if (error) throw toFoundryError(error, "Failed to delete project.");
}

// ─── Transactions ────────────────────────────────────────────────────────────

export interface SplitInput {
  profile_id: string;
  amount: number;
  percentage?: number | null;
  shares?: number | null;
  is_settled?: boolean;
}

export interface CreateTransactionInput {
  type: TransactionType;
  scope?: "project" | "personal";
  project_id?: string | null;
  amount: number;
  currency?: string;
  category: string;
  description?: string | null;
  paid_by?: string | null;
  split_mode?: SplitMode;
  payment_method?: string;
  receipt?: string | null;
  transaction_date?: string;
  splits?: SplitInput[];
}

export interface UpdateTransactionInput extends Partial<CreateTransactionInput> {
  splits?: SplitInput[];
}

export async function getTransactions(
  orgId: string,
  options?: { limit?: number; offset?: number },
): Promise<Transaction[]> {
  const orgUuid = requireUuid(orgId, "organization id");
  // NOTE: limit/offset are opt-in and MUST only be used for paginated list
  // views. Aggregate callers (dashboard metrics, debts, balances) must fetch
  // the full set — a capped page would silently undercount money.
  const hasPaging = options?.limit !== undefined || options?.offset !== undefined;
  const limit = options?.limit ?? 200;
  const offset = options?.offset ?? 0;
  let query = supabase
    .from("transactions")
    .select("*")
    .eq("organization_id", orgUuid)
    .is("deleted_at", null)
    .order("transaction_date", { ascending: false })
    .order("id", { ascending: false });
  if (hasPaging) {
    query = query.range(offset, offset + limit - 1);
  }
  const { data: rows, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load transactions.");

  const txIds = (rows ?? []).map((r: any) => r.id);
  const splitsByTx = new Map<string, TransactionSplit[]>();
  if (txIds.length > 0) {
    const { data: splitRows, error: splitError } = await supabase
      .from("transaction_splits")
      .select("*, profile:profiles!transaction_splits_profile_id_fkey(name)")
      .in("transaction_id", txIds);
    if (splitError) throw toFoundryError(splitError, "Failed to load transaction splits.");

    const splitIds = (splitRows ?? []).map((r: any) => r.id);
    const { data: balanceRows, error: balanceError } = await supabase
      .from("split_balances")
      .select("split_id, settled_amount, outstanding, is_settled")
      .in("split_id", splitIds);
    const balanceMap = new Map<string, any>();
    if (!balanceError && balanceRows) {
      for (const b of balanceRows) {
        balanceMap.set(b.split_id, b);
      }
    }

    for (const split of splitRows ?? []) {
      const balance = balanceMap.get(split.id);
      const mappedSplit = mapSplit(split);
      if (balance) {
        mappedSplit.settled_amount = toNumber(balance.settled_amount) || undefined;
        mappedSplit.outstanding = toNumber(balance.outstanding) || undefined;
        mappedSplit.is_settled = balance.is_settled ?? mappedSplit.is_settled;
      }
      const list = splitsByTx.get(split.transaction_id) ?? [];
      list.push(mappedSplit);
      splitsByTx.set(split.transaction_id, list);
    }
  }

  return (rows ?? []).map((row: any) => mapTransaction(row, splitsByTx.get(row.id) ?? []));
}

async function enrichSplitNames(splits: SplitInput[]): Promise<{ profile_id: string; profile_name?: string }[]> {
  if (splits.length === 0) return [];
  const profileIds = Array.from(new Set(splits.map((s) => s.profile_id)));
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, name")
    .in("id", profileIds);
  if (error) throw toFoundryError(error, "Failed to load split profiles.");
  const nameById = new Map((profiles ?? []).map((p: any) => [p.id, p.name]));
  return splits.map((s) => ({ profile_id: s.profile_id, profile_name: nameById.get(s.profile_id) }));
}

export async function createTransaction(orgId: string, input: CreateTransactionInput): Promise<Transaction> {
  const orgUuid = requireUuid(orgId, "organization id");
  if (!input.amount || input.amount < 0) {
    throw new FoundryError("VALIDATION", "Amount must be a positive number.");
  }
  if (!input.category.trim()) throw new FoundryError("VALIDATION", "Category is required.");

  const isPersonal = input.scope === "personal";
  const isProjectExpense = !isPersonal && input.type === "expense" && input.paid_by && (input.splits && input.splits.length > 1);

  if (isProjectExpense) {
    const splitMode = input.split_mode || "equal";
    const splitsJson = (input.splits || []).map((s) => ({
      profile_id: requireUuid(s.profile_id, "split profile id"),
      amount: s.amount,
      percentage: s.percentage ?? null,
      shares: s.shares ?? null,
    }));

    const { data: rpcResult, error: rpcError } = await supabase.rpc("create_project_expense", {
      p_org_id: orgUuid,
      p_project_id: input.project_id ? requireUuid(input.project_id, "project id") : null,
      p_amount: input.amount,
      p_category: input.category.trim(),
      p_paid_by: requireUuid(input.paid_by, "paid_by id"),
      p_split_mode: splitMode,
      p_splits: splitsJson,
      p_currency: input.currency || "INR",
      p_description: input.description ?? null,
      p_payment_method: input.payment_method || "card",
      p_transaction_date: input.transaction_date ?? new Date().toISOString(),
    });

    if (rpcError) throw toFoundryError(rpcError, "Failed to create expense via RPC.");
    return getTransactionWithSplits(rpcResult.id);
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      organization_id: orgUuid,
      type: input.type,
      scope: isPersonal ? "personal" : "project",
      project_id: isPersonal ? null : (input.project_id ? requireUuid(input.project_id, "project id") : null),
      amount: input.amount,
      currency: input.currency || "INR",
      category: input.category.trim(),
      description: input.description ?? null,
      paid_by: input.paid_by ? requireUuid(input.paid_by, "payer id") : null,
      payment_method: input.payment_method || "card",
      receipt: input.receipt ?? null,
      transaction_date: input.transaction_date ?? new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to create transaction.");

  let splits: TransactionSplit[] = [];
  if (input.splits && input.splits.length > 0) {
    const { data: splitRows, error: splitError } = await supabase
      .from("transaction_splits")
      .insert(
        input.splits.map((s) => ({
          transaction_id: data.id,
          profile_id: requireUuid(s.profile_id, "split profile id"),
          amount: s.amount,
          percentage: s.percentage ?? null,
          shares: s.shares ?? null,
          is_settled: s.is_settled ?? false,
        }))
      )
      .select("*");
    if (splitError) throw toFoundryError(splitError, "Failed to save transaction splits.");
    const names = await enrichSplitNames(input.splits);
    const nameByProfile = new Map(names.map((n) => [n.profile_id, n.profile_name]));
    splits = (splitRows ?? []).map((row: any) =>
      mapSplit({ ...row, profile: { name: nameByProfile.get(row.profile_id) } })
    );
  }

  return mapTransaction(data, splits);
}

export async function updateTransaction(
  txId: string,
  input: UpdateTransactionInput,
  replaceSplits = true
): Promise<Transaction> {
  const txUuid = requireUuid(txId, "transaction id");
  const isPersonal = input.scope === "personal";

  if (!isPersonal && (input.type === "expense" || input.splits !== undefined || input.split_mode !== undefined)) {
    const splitsJson = input.splits
      ? input.splits.map((s) => ({
          profile_id: requireUuid(s.profile_id, "split profile id"),
          amount: s.amount,
          percentage: s.percentage ?? null,
          shares: s.shares ?? null,
        }))
      : null;

    const { data: rpcResult, error: rpcError } = await supabase.rpc("update_project_expense", {
      p_tx_id: txUuid,
      p_amount: input.amount ?? null,
      p_category: input.category ? input.category.trim() : null,
      p_description: input.description ?? null,
      p_paid_by: input.paid_by ? requireUuid(input.paid_by, "paid_by id") : null,
      p_split_mode: input.split_mode ?? null,
      p_splits: splitsJson,
      p_project_id: input.project_id !== undefined ? (input.project_id ? requireUuid(input.project_id, "project id") : null) : null,
      p_transaction_date: input.transaction_date ?? null,
    });

    if (rpcError) throw toFoundryError(rpcError, "Failed to update expense via RPC.");
    return getTransactionWithSplits(rpcResult.id);
  }

  const updates: Record<string, unknown> = {};
  if (input.type !== undefined) updates.type = input.type;
  if (input.project_id !== undefined)
    updates.project_id = input.project_id ? requireUuid(input.project_id, "project id") : null;
  if (input.amount !== undefined) {
    if (input.amount < 0) throw new FoundryError("VALIDATION", "Amount must be a positive number.");
    updates.amount = input.amount;
  }
  if (input.currency !== undefined) updates.currency = input.currency;
  if (input.category !== undefined) updates.category = input.category.trim();
  if (input.description !== undefined) updates.description = input.description;
  if (input.paid_by !== undefined)
    updates.paid_by = input.paid_by ? requireUuid(input.paid_by, "payer id") : null;
  if (input.payment_method !== undefined) updates.payment_method = input.payment_method;
  if (input.transaction_date !== undefined) updates.transaction_date = input.transaction_date;

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase.from("transactions").update(updates).eq("id", txUuid);
    if (error) throw toFoundryError(error, "Failed to update transaction.");
  }

  return getTransactionWithSplits(txUuid);
}

async function getTransactionWithSplits(txUuid: string, splits?: TransactionSplit[]): Promise<Transaction> {
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("id", txUuid)
    .single();
  if (error) throw toFoundryError(error, "Failed to reload transaction.");
  if (!splits) {
    const { data: splitRows, error: splitError } = await supabase
      .from("transaction_splits")
      .select("*, profile:profiles!transaction_splits_profile_id_fkey(name)")
      .eq("transaction_id", txUuid);
    if (splitError) throw toFoundryError(splitError, "Failed to load transaction splits.");
    splits = (splitRows ?? []).map(mapSplit);
  }
  return mapTransaction(data, splits);
}

export async function deleteTransaction(txId: string): Promise<void> {
  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", requireUuid(txId, "transaction id"));
  if (error) throw toFoundryError(error, "Failed to delete transaction.");
}

// ─── Notes ───────────────────────────────────────────────────────────────────

export async function getNotes(projectId: string): Promise<ProjectNote[]> {
  const { data, error } = await supabase
    .from("project_notes")
    .select("*, author:profiles!project_notes_author_id_fkey(id, name)")
    .eq("project_id", requireUuid(projectId, "project id"))
    .order("created_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load notes.");
  return (data ?? []).map(mapNote);
}

export async function getAllNotes(orgId: string): Promise<ProjectNote[]> {
  const { data, error } = await supabase
    .from("project_notes")
    .select("*, author:profiles!project_notes_author_id_fkey(id, name)")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("created_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load notes.");
  return (data ?? []).map(mapNote);
}

export async function createNote(
  orgId: string,
  projectId: string | null,
  input: { title: string; content?: string }
): Promise<ProjectNote> {
  if (!input.title.trim()) throw new FoundryError("VALIDATION", "Note title is required.");
  const caller = await getCurrentUser();
  const { data, error } = await supabase
    .from("project_notes")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      project_id: projectId ? requireUuid(projectId, "project id") : null,
      author_id: requireUuid(caller.id, "author id"),
      title: input.title.trim(),
      content: input.content ?? "",
    })
    .select("*, author:profiles!project_notes_author_id_fkey(id, name)")
    .single();
  if (error) throw toFoundryError(error, "Failed to create note.");
  return mapNote(data);
}

export async function deleteNote(noteId: string): Promise<void> {
  const { error } = await supabase
    .from("project_notes")
    .delete()
    .eq("id", requireUuid(noteId, "note id"));
  if (error) throw toFoundryError(error, "Failed to delete note.");
}

export async function updateNote(
  noteId: string,
  input: { title?: string; content?: string }
): Promise<ProjectNote> {
  const updates: Record<string, unknown> = {};
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new FoundryError("VALIDATION", "Note title is required.");
    updates.title = input.title.trim();
  }
  if (input.content !== undefined) updates.content = input.content.trim();
  if (Object.keys(updates).length === 0) throw new FoundryError("VALIDATION", "Nothing to update.");
  const caller = await getCurrentUser();
  updates.updated_by = caller.id;

  const { data, error } = await supabase
    .from("project_notes")
    .update(updates)
    .eq("id", requireUuid(noteId, "note id"))
    .select("*, author:profiles!project_notes_author_id_fkey(id, name)")
    .single();
  if (error) throw toFoundryError(error, "Failed to update note.");
  return mapNote(data);
}

// ─── Tasks ───────────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  project_id: string;
  parent_task_id?: string | null;
  title: string;
  description?: string | null;
  status?: Task["status"];
  priority?: Task["priority"];
  assignee_id?: string | null;
  due_date?: string | null;
}

export type UpdateTaskInput = Partial<Omit<CreateTaskInput, "project_id" | "parent_task_id">>;

export async function getTasks(orgId: string, projectId?: string): Promise<Task[]> {
  let query = supabase
    .from("tasks")
    .select("*, assignee:profiles!tasks_assignee_id_fkey(id, name)")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("created_at", { ascending: true });
  if (projectId) {
    query = query.eq("project_id", requireUuid(projectId, "project id"));
  }
  const { data, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load tasks.");

  const rows = (data ?? []) as any[];
  const childrenByParent = new Map<string | null, Task[]>();
  for (const row of rows) {
    const parent = row.parent_task_id ?? null;
    const list = childrenByParent.get(parent) ?? [];
    list.push(mapTask(row));
    childrenByParent.set(parent, list);
  }
  return (childrenByParent.get(null) ?? []).map((task) => {
    const subtasks = childrenByParent.get(task.id) ?? [];
    return {
      ...task,
      subtasks,
      subtask_count: subtasks.length,
      subtasks_done: subtasks.filter((s) => s.status === "done").length,
    };
  });
}

export async function createTask(orgId: string, input: CreateTaskInput): Promise<Task> {
  if (!input.title.trim()) throw new FoundryError("VALIDATION", "Task title is required.");
  const caller = await getCurrentUser();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      project_id: requireUuid(input.project_id, "project id"),
      parent_task_id: input.parent_task_id ? requireUuid(input.parent_task_id, "parent task id") : null,
      title: input.title.trim(),
      description: input.description ?? null,
      status: input.status ?? "todo",
      priority: input.priority ?? "medium",
      assignee_id: input.assignee_id ? requireUuid(input.assignee_id, "assignee id") : null,
      due_date: input.due_date ?? null,
      created_by: requireUuid(caller.id, "creator id"),
    })
    .select("*, assignee:profiles!tasks_assignee_id_fkey(id, name)")
    .single();
  if (error) throw toFoundryError(error, "Failed to create task.");
  return mapTask(data);
}

export async function updateTask(taskId: string, input: UpdateTaskInput): Promise<Task> {
  const updates: Record<string, unknown> = {};
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.description !== undefined) updates.description = input.description;
  if (input.status !== undefined) updates.status = input.status;
  if (input.priority !== undefined) updates.priority = input.priority;
  if (input.assignee_id !== undefined)
    updates.assignee_id = input.assignee_id ? requireUuid(input.assignee_id, "assignee id") : null;
  if (input.due_date !== undefined) updates.due_date = input.due_date;
  if (Object.keys(updates).length === 0) throw new FoundryError("VALIDATION", "Nothing to update.");
  if (updates.status === "done") updates.completed_at = new Date().toISOString();
  if (input.status !== undefined && input.status !== "done") updates.completed_at = null;

  const { data, error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("id", requireUuid(taskId, "task id"))
    .select("*, assignee:profiles!tasks_assignee_id_fkey(id, name)")
    .single();
  if (error) throw toFoundryError(error, "Failed to update task.");
  return mapTask(data);
}

export async function deleteTask(taskId: string): Promise<void> {
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", requireUuid(taskId, "task id"));
  if (error) throw toFoundryError(error, "Failed to delete task.");
}

// ─── Calendar events ─────────────────────────────────────────────────────────

export interface CreateCalendarEventInput {
  project_id?: string | null;
  task_id?: string | null;
  title: string;
  description?: string | null;
  start_at: string;
  end_at: string;
  timezone?: string;
  location?: string | null;
}

export async function getCalendarEvents(orgId: string): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from("calendar_events")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("start_at", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load calendar events.");
  return (data ?? []).map(mapEvent);
}

export async function createCalendarEvent(orgId: string, input: CreateCalendarEventInput): Promise<CalendarEvent> {
  if (!input.title.trim()) throw new FoundryError("VALIDATION", "Event title is required.");
  if (!input.start_at || !input.end_at) throw new FoundryError("VALIDATION", "Start and end times are required.");
  if (new Date(input.end_at) <= new Date(input.start_at)) {
    throw new FoundryError("VALIDATION", "End time must be after start time.");
  }
  const caller = await getCurrentUser();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      project_id: input.project_id ? requireUuid(input.project_id, "project id") : null,
      task_id: input.task_id ? requireUuid(input.task_id, "task id") : null,
      created_by: requireUuid(caller.id, "creator id"),
      title: input.title.trim(),
      description: input.description ?? null,
      start_at: input.start_at,
      end_at: input.end_at,
      timezone: input.timezone ?? "UTC",
      location: input.location ?? null,
    })
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to create calendar event.");
  return mapEvent(data);
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  const { error } = await supabase
    .from("calendar_events")
    .delete()
    .eq("id", requireUuid(eventId, "event id"));
  if (error) throw toFoundryError(error, "Failed to delete calendar event.");
}

// ─── Calendar integration ────────────────────────────────────────────────────

export async function getCalendarIntegration(userId: string): Promise<CalendarIntegration | null> {
  const { data, error } = await supabase
    .from("calendar_integrations")
    .select("*")
    .eq("user_id", requireUuid(userId, "user id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load calendar integration.");
  return (data as CalendarIntegration | null) ?? null;
}

export async function setCalendarIntegration(
  userId: string,
  state: Partial<Pick<CalendarIntegration, "is_connected" | "access_token" | "refresh_token" | "expires_at">>
): Promise<void> {
  const { error } = await supabase.from("calendar_integrations").upsert(
    {
      user_id: requireUuid(userId, "user id"),
      provider: "google",
      is_connected: state.is_connected ?? false,
      access_token: state.access_token ?? null,
      refresh_token: state.refresh_token ?? null,
      expires_at: state.expires_at ?? null,
    },
    { onConflict: "user_id" }
  );
  if (error) throw toFoundryError(error, "Failed to update calendar integration.");
}

// ─── Zoho account mappings ───────────────────────────────────────────────────

export async function getAccountMappings(orgId: string): Promise<AccountMapping[]> {
  const { data, error } = await supabase
    .from("account_mappings")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("category", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load account mappings.");
  return (data ?? []).map((row: any) => ({
    id: row.id,
    organization_id: row.organization_id,
    category: row.category,
    zoho_account: row.zoho_account,
    payment_method: row.payment_method ?? undefined,
    zoho_payment_account: row.zoho_payment_account ?? undefined,
    created_at: row.created_at,
  }));
}

export async function upsertAccountMapping(orgId: string, input: {
  category: string;
  zoho_account: string;
  payment_method?: string;
  zoho_payment_account?: string;
}): Promise<void> {
  if (!input.category.trim() || !input.zoho_account.trim()) {
    throw new FoundryError("VALIDATION", "Category and Zoho account are required.");
  }
  const { error } = await supabase.from("account_mappings").upsert(
    {
      organization_id: requireUuid(orgId, "organization id"),
      category: input.category.trim(),
      zoho_account: input.zoho_account.trim(),
      payment_method: input.payment_method || null,
      zoho_payment_account: input.zoho_payment_account || null,
    },
    { onConflict: "organization_id,category" }
  );
  if (error) throw toFoundryError(error, "Failed to save account mapping.");
}

// ─── Categories (org-scoped transaction categories) ──────────────────────────

export interface CategoryRow {
  id: string;
  organization_id: string;
  name: string;
  type: TransactionType;
  icon?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export async function getCategories(orgId: string): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("name", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load categories.");
  return (data ?? []).map((row: any) => ({
    id: row.id,
    organization_id: row.organization_id,
    name: row.name,
    type: row.type as TransactionType,
    icon: row.icon ?? undefined,
    description: row.description ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export interface CreateCategoryInput {
  name: string;
  type: TransactionType;
  icon?: string;
  description?: string;
}

export async function createCategory(orgId: string, input: CreateCategoryInput): Promise<Category> {
  const name = input.name.trim();
  if (!name) {
    throw new FoundryError("VALIDATION", "Category name is required.");
  }
  const { data, error } = await supabase
    .from("categories")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      name,
      type: input.type,
      icon: input.icon?.trim() || null,
      description: input.description?.trim() || null,
    })
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to create category.");
  return {
    id: data.id,
    organization_id: data.organization_id,
    name: data.name,
    type: data.type as TransactionType,
    icon: data.icon ?? undefined,
    description: data.description ?? undefined,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export interface UpdateCategoryInput {
  name?: string;
  icon?: string;
  description?: string;
}

export async function updateCategory(categoryId: string, input: UpdateCategoryInput): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new FoundryError("VALIDATION", "Category name cannot be empty.");
    patch.name = name;
  }
  if (input.icon !== undefined) patch.icon = input.icon.trim() || null;
  if (input.description !== undefined) patch.description = input.description.trim() || null;

  const { error } = await supabase
    .from("categories")
    .update(patch)
    .eq("id", requireUuid(categoryId, "category id"));
  if (error) throw toFoundryError(error, "Failed to update category.");
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", requireUuid(categoryId, "category id"));
  if (error) throw toFoundryError(error, "Failed to delete category.");
}

// ─── Export batches ──────────────────────────────────────────────────────────

export async function getExportBatches(orgId: string): Promise<ExportBatch[]> {
  const { data, error } = await supabase
    .from("export_batches")
    .select("*, profile:profiles!export_batches_downloaded_by_fkey(id, name)")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("created_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load export history.");
  return (data ?? []).map(mapExportBatch);
}

export async function recordExportBatch(orgId: string, input: {
  export_type: ExportType;
  record_count: number;
  total_amount: number;
}): Promise<void> {
  const caller = await getCurrentUser();
  const { error } = await supabase.from("export_batches").insert({
    organization_id: requireUuid(orgId, "organization id"),
    export_type: input.export_type,
    record_count: input.record_count,
    total_amount: input.total_amount,
    downloaded_by: requireUuid(caller.id, "user id"),
  });
  if (error) throw toFoundryError(error, "Failed to record export batch.");
}

// ─── Activity feed ───────────────────────────────────────────────────────────

export async function getActivity(orgId: string, projectId?: string): Promise<ActivityItem[]> {
  let query = supabase
    .from("activity")
    .select("*, actor:profiles!activity_actor_id_fkey(id, name)")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("created_at", { ascending: false });
  if (projectId) {
    query = query.eq("project_id", requireUuid(projectId, "project id"));
  }
  const { data, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load activity.");
  return (data ?? []).map(mapActivity);
}

export interface AddActivityInput {
  project_id?: string | null;
  type: string;
  description: string;
  metadata?: Record<string, unknown>;
}

export async function addActivity(orgId: string, input: AddActivityInput): Promise<void> {
  const caller = await getCurrentUser();
  const { error } = await supabase.from("activity").insert({
    organization_id: requireUuid(orgId, "organization id"),
    project_id: input.project_id ? requireUuid(input.project_id, "project id") : null,
    actor_id: requireUuid(caller.id, "actor id"),
    type: input.type,
    description: input.description,
    metadata: input.metadata ?? {},
  });
  if (error) throw toFoundryError(error, "Failed to record activity.");
}

// ─── Settlements & payments ─────────────────────────────────────────────────

export interface CreateSettlementInput {
  organization_id: string;
  transaction_id: string;
  split_id: string;
  payer_user_id: string;
  payee_user_id: string;
  amount: number;
  method?: SettlementMethod;
  upi_txn_ref?: string | null;
  note?: string | null;
}

function mapSettlement(row: any): Settlement {
  return {
    id: row.id,
    organization_id: row.organization_id,
    transaction_id: row.transaction_id,
    split_id: row.split_id,
    payer_user_id: row.payer_user_id,
    payee_user_id: row.payee_user_id,
    payer_name: row.payer?.name ?? undefined,
    payee_name: row.payee?.name ?? undefined,
    amount: toNumber(row.amount),
    method: (row.method ?? "upi") as SettlementMethod,
    upi_txn_ref: row.upi_txn_ref ?? null,
    status: (row.status ?? "confirmed") as SettlementStatus,
    marked_by: row.marked_by ?? "",
    marked_by_name: row.marker?.name ?? undefined,
    marked_at: row.marked_at,
    note: row.note ?? null,
    reversed_at: row.reversed_at ?? null,
    reversed_by: row.reversed_by ?? null,
    reversal_note: row.reversal_note ?? null,
    created_at: row.created_at,
  };
}

export async function getSettlements(orgId: string): Promise<Settlement[]> {
  const { data, error } = await supabase
    .from("settlements")
    .select("*, payer:profiles!settlements_payer_user_id_fkey(id, name), payee:profiles!settlements_payee_user_id_fkey(id, name), marker:profiles!settlements_marked_by_fkey(id, name)")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .is("reversed_at", null)
    .order("marked_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load settlements.");
  return (data ?? []).map(mapSettlement);
}

export interface SettleUpResult {
  settled_count: number;
  total_amount: number;
  settlement_ids: string[];
}

export async function settleUp(orgId: string, creditorId: string, splitIds: string[], payerId?: string): Promise<SettleUpResult> {
  const { data, error } = await supabase.rpc("settle_up", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_creditor_id: requireUuid(creditorId, "creditor id"),
    p_split_ids: splitIds.map((id) => requireUuid(id, "split id")),
    p_payer_id: payerId ? requireUuid(payerId, "payer id") : null,
  });
  if (error) throw toFoundryError(error, "Failed to settle up.");
  return data as SettleUpResult;
}

export interface SettleAllResult {
  total_amount: number;
  creditors: Array<{ creditor_id: string; amount: number }>;
}

export async function settleAll(orgId: string): Promise<SettleAllResult> {
  const { data, error } = await supabase.rpc("settle_all", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to settle all.");
  return data as SettleAllResult;
}

export async function reverseSettlement(settlementId: string, note?: string | null): Promise<Settlement> {
  const { data, error } = await supabase.rpc("reverse_settlement", {
    p_settlement_id: requireUuid(settlementId, "settlement id"),
    p_note: note ?? null,
  });
  if (error) throw toFoundryError(error, "Failed to reverse settlement.");
  return mapSettlement(data);
}

export interface SimplifiedDebtItem {
  from_id: string;
  to_id: string;
  amount: number;
}

export async function calculateSimplifiedDebtGraph(orgId: string): Promise<SimplifiedDebtItem[]> {
  const { data, error } = await supabase.rpc("calculate_simplified_debt_graph", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to calculate simplified debt graph.");
  return (data ?? []) as SimplifiedDebtItem[];
}

export async function createSettlement(input: CreateSettlementInput): Promise<Settlement> {
  const caller = await getCurrentUser();
  if (!input.amount || input.amount <= 0) {
    throw new FoundryError("VALIDATION", "Settlement amount must be a positive number.");
  }
  const { data, error } = await supabase
    .from("settlements")
    .insert({
      organization_id: requireUuid(input.organization_id, "organization id"),
      transaction_id: requireUuid(input.transaction_id, "transaction id"),
      split_id: requireUuid(input.split_id, "split id"),
      payer_user_id: requireUuid(input.payer_user_id, "payer id"),
      payee_user_id: requireUuid(input.payee_user_id, "payee id"),
      amount: input.amount,
      method: input.method ?? "upi",
      upi_txn_ref: input.upi_txn_ref ?? null,
      status: "confirmed",
      marked_by: requireUuid(caller.id, "actor id"),
      marked_at: new Date().toISOString(),
      note: input.note ?? null,
    })
    .select("*, payer:profiles!settlements_payer_user_id_fkey(id, name), payee:profiles!settlements_payee_user_id_fkey(id, name), marker:profiles!settlements_marked_by_fkey(id, name)")
    .single();
  if (error) throw toFoundryError(error, "Failed to record settlement.");
  return mapSettlement(data);
}

export async function updateProfileUpi(userId: string, upiId: string): Promise<Profile> {
  const trimmed = (upiId || "").trim();
  const upiRe = /^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/;
  if (trimmed && !upiRe.test(trimmed)) {
    throw new FoundryError("VALIDATION", "Enter a valid UPI ID (e.g. name@okhdfc).");
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ upi_id: trimmed || null })
    .eq("id", requireUuid(userId, "profile id"))
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to update your UPI ID.");
  return mapProfile(data);
}
