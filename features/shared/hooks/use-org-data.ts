"use client";

// ============================================================================
// Shared org-scoped data hooks.
//
// Every query is keyed by the active organization id from OrgContext so that
// switching orgs invalidates and reloads all data. Mutations invalidate their
// own slice plus the dashboard/activity slices. All reads/writes go through
// lib/data.ts to Supabase — no in-memory store, no sync layer, no localStorage.
// ============================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/components/org-context";
import * as data from "@/lib/data";
import { FinancialEngine } from "@/lib/financial-engine";
import type {
  AccountMapping,
  ActivityItem,
  CalendarEvent,
  ExportBatch,
  FounderSettlementSummary,
  OrganizationMember,
  Profile,
  Project,
  ProjectNote,
  Settlement,
  Task,
  Transaction,
  Category,
} from "@/types";

export function useActiveOrgId(): string | null {
  const { currentOrg } = useOrg();
  return currentOrg?.id ?? null;
}

export function useCurrentUser() {
  return useQuery({
    queryKey: ["current-user"],
    queryFn: async () => {
      const user = await data.getSessionUser();
      if (!user) return null;
      const profile = await data.ensureProfile(user);
      return { user, profile };
    },
    staleTime: 1000 * 60 * 2,
  });
}

function invalidateFinances(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["transactions", orgId] });
  queryClient.invalidateQueries({ queryKey: ["settlements", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
}

function invalidateProjects(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["projects", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
  queryClient.invalidateQueries({ queryKey: ["activity", orgId] });
}

function invalidateOrgMembers(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["members", orgId] });
  queryClient.invalidateQueries({ queryKey: ["invites", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
  queryClient.invalidateQueries({ queryKey: ["organizations"] });
}

function invalidateTasks(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["tasks", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
  queryClient.invalidateQueries({ queryKey: ["activity", orgId] });
}

function invalidateNotes(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["notes", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
  queryClient.invalidateQueries({ queryKey: ["activity", orgId] });
}

function invalidateEvents(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["calendar-events", orgId] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-data", orgId] });
  queryClient.invalidateQueries({ queryKey: ["activity", orgId] });
}

function invalidateCategories(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["categories", orgId] });
}

function invalidateExports(queryClient: ReturnType<typeof useQueryClient>, orgId: string | null) {
  if (!orgId) return;
  queryClient.invalidateQueries({ queryKey: ["export-batches", orgId] });
  queryClient.invalidateQueries({ queryKey: ["mappings", orgId] });
}

// ─── Members ────────────────────────────────────────────────────────────────

export function useOrgMembers() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["members", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getOrgMembers(orgId!),
  });
}

export function membersToProfiles(members: OrganizationMember[]): Profile[] {
  return members.map((m) => ({
    id: m.user_id,
    name: m.user_name || (m.user_email ? m.user_email.split("@")[0] : "Team Member"),
    email: m.user_email || "",
    avatar: m.user_avatar || undefined,
  }));
}

export function useRemoveMember() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (userId: string) => data.removeMember(orgId!, userId),
    onSuccess: () => {
      if (orgId) {
        invalidateOrgMembers(queryClient, orgId);
      }
    },
  });
}

export function useUpdateMemberRole() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: data.OrgMembership["role"] }) =>
      data.updateMemberRole(orgId!, userId, role),
    onSuccess: () => {
      if (orgId) invalidateOrgMembers(queryClient, orgId);
    },
  });
}

// ─── Transactions ───────────────────────────────────────────────────────────

export function useTransactions() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["transactions", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getTransactions(orgId!),
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateTransactionInput) => data.createTransaction(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateFinances(queryClient, orgId);
    },
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ txId, input }: { txId: string; input: data.UpdateTransactionInput }) =>
      data.updateTransaction(txId, input),
    onSuccess: () => {
      if (orgId) invalidateFinances(queryClient, orgId);
    },
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (txId: string) => data.deleteTransaction(txId),
    onSuccess: () => {
      if (orgId) invalidateFinances(queryClient, orgId);
    },
  });
}

// ─── Projects ───────────────────────────────────────────────────────────────

export function useProjects(includeArchived = true) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["projects", orgId ?? "none", includeArchived],
    enabled: !!orgId,
    queryFn: () => data.getProjects(orgId!, includeArchived),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateProjectInput) => data.createProject(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateProjects(queryClient, orgId);
    },
  });
}

export function useArchiveProject() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (projectId: string) => data.archiveProject(projectId),
    onSuccess: () => {
      if (orgId) invalidateProjects(queryClient, orgId);
    },
  });
}

export function useRestoreProject() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (projectId: string) => data.restoreProject(projectId),
    onSuccess: () => {
      if (orgId) invalidateProjects(queryClient, orgId);
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (projectId: string) => data.deleteProject(projectId),
    onSuccess: () => {
      if (orgId) invalidateProjects(queryClient, orgId);
    },
  });
}

// ─── Notes ──────────────────────────────────────────────────────────────────

export function useNotes(projectId: string | null) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["notes", orgId ?? "none", projectId ?? "none"],
    enabled: !!projectId && !!orgId,
    queryFn: () => data.getNotes(projectId!),
  });
}

export function useAllNotes() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["notes", orgId ?? "none", "all"],
    enabled: !!orgId,
    queryFn: () => data.getAllNotes(orgId!),
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ projectId, input }: { projectId?: string | null; input: { title: string; content?: string } }) =>
      data.createNote(orgId!, projectId ?? null, input),
    onSuccess: () => {
      if (orgId) invalidateNotes(queryClient, orgId);
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (noteId: string) => data.deleteNote(noteId),
    onSuccess: () => {
      if (orgId) invalidateNotes(queryClient, orgId);
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ noteId, input }: { noteId: string; input: { title?: string; content?: string } }) =>
      data.updateNote(noteId, input),
    onSuccess: () => {
      if (orgId) invalidateNotes(queryClient, orgId);
    },
  });
}

// ─── Tasks ──────────────────────────────────────────────────────────────────

export function useTasks(projectId?: string | null) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["tasks", orgId ?? "none", projectId ?? "all"],
    enabled: !!orgId,
    queryFn: () => data.getTasks(orgId!, projectId ?? undefined),
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateTaskInput) => data.createTask(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateTasks(queryClient, orgId);
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: data.UpdateTaskInput }) =>
      data.updateTask(taskId, input),
    onSuccess: () => {
      if (orgId) invalidateTasks(queryClient, orgId);
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (taskId: string) => data.deleteTask(taskId),
    onSuccess: () => {
      if (orgId) invalidateTasks(queryClient, orgId);
    },
  });
}

// ─── Calendar events ────────────────────────────────────────────────────────

export function useCalendarEvents() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["calendar-events", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getCalendarEvents(orgId!),
  });
}

export function useCreateCalendarEvent() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateCalendarEventInput) => data.createCalendarEvent(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateEvents(queryClient, orgId);
    },
  });
}

export function useDeleteCalendarEvent() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (eventId: string) => data.deleteCalendarEvent(eventId),
    onSuccess: () => {
      if (orgId) invalidateEvents(queryClient, orgId);
    },
  });
}

export function useCalendarIntegration() {
  const { data: current } = useCurrentUser();
  const userId = current?.user?.id ?? null;
  return useQuery({
    queryKey: ["calendar-integration", userId ?? "none"],
    enabled: !!userId,
    queryFn: () => data.getCalendarIntegration(userId!),
  });
}

// ─── Account mappings ───────────────────────────────────────────────────────

export function useAccountMappings() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["mappings", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getAccountMappings(orgId!),
  });
}

export function useUpsertAccountMapping() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: { category: string; zoho_account: string; payment_method?: string; zoho_payment_account?: string }) =>
      data.upsertAccountMapping(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateExports(queryClient, orgId);
    },
  });
}

// ─── Categories ──────────────────────────────────────────────────────────────

export function useCategories() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["categories", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getCategories(orgId!),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateCategoryInput) => data.createCategory(orgId!, input),
    onSuccess: () => {
      if (orgId) queryClient.invalidateQueries({ queryKey: ["categories", orgId] });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ categoryId, input }: { categoryId: string; input: data.UpdateCategoryInput }) =>
      data.updateCategory(categoryId, input),
    onSuccess: () => {
      if (orgId) queryClient.invalidateQueries({ queryKey: ["categories", orgId] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (categoryId: string) => data.deleteCategory(categoryId),
    onSuccess: () => {
      if (orgId) queryClient.invalidateQueries({ queryKey: ["categories", orgId] });
    },
  });
}

// ─── Export batches ─────────────────────────────────────────────────────────

export function useExportBatches() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["export-batches", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getExportBatches(orgId!),
  });
}

export function useRecordExportBatch() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: { export_type: ExportBatch["export_type"]; record_count: number; total_amount: number }) =>
      data.recordExportBatch(orgId!, input),
    onSuccess: () => {
      if (orgId) invalidateExports(queryClient, orgId);
    },
  });
}

// ─── Activity ───────────────────────────────────────────────────────────────

export function useActivity(projectId?: string | null) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["activity", orgId ?? "none", projectId ?? "all"],
    enabled: !!orgId,
    queryFn: () => data.getActivity(orgId!, projectId ?? undefined),
  });
}

// ─── Invitations ────────────────────────────────────────────────────────────

export function useInvites() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["invites", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getOrgInvites(orgId!),
  });
}

export function useCreateInvite() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ email, role }: { email: string; role: data.OrgMembership["role"] }) =>
      data.createInvite(orgId!, email, role),
    onSuccess: () => {
      if (orgId) invalidateOrgMembers(queryClient, orgId);
    },
  });
}

export function useRevokeInvite() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (token: string) => data.revokeInvite(token),
    onSuccess: () => {
      if (orgId) invalidateOrgMembers(queryClient, orgId);
    },
  });
}

// ─── Dashboard (computed) ───────────────────────────────────────────────────

export interface DashboardData {
  metrics: ReturnType<typeof FinancialEngine.calculateMetrics>;
  debts: ReturnType<typeof FinancialEngine.calculateDebts>;
  productCosts: ReturnType<typeof FinancialEngine.calculateProductCosts>;
  transactions: Transaction[];
  recentTransactions: Transaction[];
  projects: Project[];
  profiles: Profile[];
  members: OrganizationMember[];
  settlements: Settlement[];
  openTasks: Task[];
  upcomingEvents: CalendarEvent[];
  pendingSplitTotal: number;
}

export function useDashboardData() {
  const orgId = useActiveOrgId();
  return useQuery<DashboardData>({
    queryKey: ["dashboard-data", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: async () => {
      const [transactions, projects, members, settlements, tasks, events] = await Promise.all([
        data.getTransactions(orgId!),
        data.getProjects(orgId!),
        data.getOrgMembers(orgId!),
        data.getSettlements(orgId!).catch(() => [] as Settlement[]),
        data.getTasks(orgId!).catch(() => [] as Task[]),
        data.getCalendarEvents(orgId!).catch(() => [] as CalendarEvent[]),
      ]);
      const profiles = membersToProfiles(members);
      const currentUserId = (await data.getSessionUser())?.id ?? "";
      const metrics = FinancialEngine.calculateMetrics(transactions, currentUserId, settlements);
      const now = new Date();
      const openTasks = tasks
        .filter((t) => !t.parent_task_id && t.status !== "done")
        .sort((a, b) => Number(new Date(a.created_at)) - Number(new Date(b.created_at)))
        .slice(0, 6);
      const upcomingEvents = events
        .filter((e) => !e.end_at || new Date(e.end_at) >= now)
        .sort((a, b) => Number(new Date(a.start_at)) - Number(new Date(b.start_at)))
        .slice(0, 5);
      return {
        metrics,
        debts: FinancialEngine.calculateDebts(transactions, profiles, settlements),
        productCosts: FinancialEngine.calculateProductCosts(transactions, projects),
        transactions,
        recentTransactions: transactions.slice(0, 5),
        projects,
        profiles,
        members,
        settlements,
        openTasks,
        upcomingEvents,
        pendingSplitTotal: metrics.pendingSplitTotal,
      };
    },
  });
}

// ─── Settlements & payments ─────────────────────────────────────────────────

export function useSettlements() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["settlements", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getSettlements(orgId!),
  });
}

export function useCreateSettlement() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: (input: data.CreateSettlementInput) => data.createSettlement(input),
    onSuccess: () => {
      if (orgId) invalidateFinances(queryClient, orgId);
    },
  });
}

export function useSettleUp() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ creditorId, splitIds, payerId }: { creditorId: string; splitIds: string[]; payerId?: string }) =>
      data.settleUp(orgId!, creditorId, splitIds, payerId),
    onSuccess: () => {
      if (orgId) {
        invalidateFinances(queryClient, orgId);
        queryClient.invalidateQueries({ queryKey: ["simplified-debt-graph", orgId] });
      }
    },
  });
}

export function useSettleAll() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: () => data.settleAll(orgId!),
    onSuccess: () => {
      if (orgId) {
        invalidateFinances(queryClient, orgId);
        queryClient.invalidateQueries({ queryKey: ["simplified-debt-graph", orgId] });
      }
    },
  });
}

export function useReverseSettlement() {
  const queryClient = useQueryClient();
  const orgId = useActiveOrgId();
  return useMutation({
    mutationFn: ({ settlementId, note }: { settlementId: string; note?: string | null }) =>
      data.reverseSettlement(settlementId, note),
    onSuccess: () => {
      if (orgId) {
        invalidateFinances(queryClient, orgId);
        queryClient.invalidateQueries({ queryKey: ["simplified-debt-graph", orgId] });
      }
    },
  });
}

export function useSimplifiedDebtGraph() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["simplified-debt-graph", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.calculateSimplifiedDebtGraph(orgId!),
  });
}

export function useUpdateProfileUpi() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, upiId }: { userId: string; upiId: string }) =>
      data.updateProfileUpi(userId, upiId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["current-user"] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
    },
  });
}

export function usePersonalSummary(userId?: string | null) {
  const orgId = useActiveOrgId();
  const { data: current } = useCurrentUser();
  const uid = userId ?? current?.profile?.id ?? null;
  return useQuery({
    queryKey: ["personal-summary", orgId ?? "none", uid ?? "none"],
    enabled: !!orgId && !!uid,
    queryFn: () => data.getPersonalSummary(orgId!, uid!),
  });
}

export function useVentureSummary() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["venture-summary", orgId ?? "none"],
    enabled: !!orgId,
    queryFn: () => data.getVentureSummary(orgId!),
  });
}

export function useProjectFinanceSummary(projectId?: string | null) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: ["project-finance-summary", orgId ?? "none", projectId ?? "none"],
    enabled: !!orgId && !!projectId,
    queryFn: () => data.getProjectFinanceSummary(orgId!, projectId!),
  });
}

export function useMyTransactions(filters?: import("@/lib/data").TransactionFilters) {
  const orgId = useActiveOrgId();
  const { data: current } = useCurrentUser();
  const uid = current?.profile?.id ?? null;
  return useQuery({
    queryKey: ["my-transactions", orgId ?? "none", uid ?? "none", JSON.stringify(filters ?? {})],
    enabled: !!orgId && !!uid,
    queryFn: () => data.getTransactionsInvolvingUser(orgId!, uid!, filters),
  });
}
