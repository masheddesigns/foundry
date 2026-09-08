import type { Transaction, TransactionSplit, TransactionType, SplitMode } from "@/types";
import { supabase } from "../supabase-client";
import { FinancialEngine } from "../financial-engine";
import { requireUuid, toFoundryError, toNumber, FoundryError } from "./errors";
import { mapSplit, mapTransaction } from "./mappers";
import { getSettlements } from "./settlements";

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

export interface TransactionFilters {
  limit?: number;
  offset?: number;
  projectId?: string | null;
  type?: TransactionType | TransactionType[];
  scope?: "project" | "personal";
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

function applyTransactionFilters(
  query: any,
  orgUuid: string,
  filters?: TransactionFilters,
) {
  let q = query
    .eq("organization_id", orgUuid)
    .is("deleted_at", null);
  if (!filters) return q;
  if (filters.projectId !== undefined) {
    q = filters.projectId === null ? q.is("project_id", null) : q.eq("project_id", requireUuid(filters.projectId, "project id"));
  }
  if (filters.type !== undefined) {
    const types = Array.isArray(filters.type) ? filters.type : [filters.type];
    q = types.length === 1 ? q.eq("type", types[0]) : q.in("type", types);
  }
  if (filters.scope !== undefined) {
    q = q.eq("scope", filters.scope);
  }
  if (filters.dateFrom) {
    q = q.gte("transaction_date", filters.dateFrom);
  }
  if (filters.dateTo) {
    q = q.lte("transaction_date", filters.dateTo);
  }
  if (filters.search) {
    const term = filters.search.replace(/[,()]/g, "").trim();
    if (term) {
      q = q.or(`description.ilike.*${term}*,category.ilike.*${term}*`);
    }
  }
  return q;
}

async function attachSplitsToTransactions(rows: any[]): Promise<Transaction[]> {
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

export async function getTransactions(
  orgId: string,
  options?: TransactionFilters,
): Promise<Transaction[]> {
  const orgUuid = requireUuid(orgId, "organization id");
  // NOTE: limit/offset are opt-in and MUST only be used for paginated list
  // views. Aggregate callers (dashboard metrics, debts, balances) must fetch
  // the full set — a capped page would silently undercount money.
  const hasPaging = options?.limit !== undefined || options?.offset !== undefined;
  const limit = options?.limit ?? 200;
  const offset = options?.offset ?? 0;
  let query = applyTransactionFilters(
    supabase.from("transactions").select("*"),
    orgUuid,
    options,
  )
    .order("transaction_date", { ascending: false })
    .order("id", { ascending: false });
  if (hasPaging) {
    query = query.range(offset, offset + limit - 1);
  }
  const { data: rows, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load transactions.");

  return attachSplitsToTransactions(rows ?? []);
}

/**
 * Transactions involving a user: paid by them OR containing their split.
 * Inclusion reason is derivable per row (paid_by / splits) — callers must
 * not infer it from filters alone.
 */
export async function getTransactionsInvolvingUser(
  orgId: string,
  userId: string,
  options?: TransactionFilters,
): Promise<Transaction[]> {
  const orgUuid = requireUuid(orgId, "organization id");
  const userUuid = requireUuid(userId, "user id");

  const { data: splitRows, error: splitError } = await supabase
    .from("transaction_splits")
    .select("transaction_id")
    .eq("profile_id", userUuid);
  if (splitError) throw toFoundryError(splitError, "Failed to load user splits.");
  const viaSplitIds = Array.from(new Set((splitRows ?? []).map((r: any) => r.transaction_id)));

  let query = applyTransactionFilters(
    supabase.from("transactions").select("*"),
    orgUuid,
    options,
  );
  if (viaSplitIds.length > 0) {
    query = query.or(`paid_by.eq.${userUuid},id.in.(${viaSplitIds.join(",")})`);
  } else {
    query = query.eq("paid_by", userUuid);
  }
  const hasPaging = options?.limit !== undefined || options?.offset !== undefined;
  const limit = options?.limit ?? 200;
  const offset = options?.offset ?? 0;
  query = query
    .order("transaction_date", { ascending: false })
    .order("id", { ascending: false });
  if (hasPaging) {
    query = query.range(offset, offset + limit - 1);
  }
  const { data: rows, error } = await query;
  if (error) throw toFoundryError(error, "Failed to load user transactions.");

  return attachSplitsToTransactions(rows ?? []);
}

// ─── Financial summaries (single-truth views for UI) ───────────────────────
// These aggregate over the FULL transaction set for the scope — they never
// accept limit/offset, so paginated list views cannot corrupt money math.

export async function getPersonalSummary(
  orgId: string,
  userId: string,
): Promise<import("@/types").PersonalFinanceSummary> {
  const [transactions, settlements] = await Promise.all([
    getTransactions(orgId),
    getSettlements(orgId).catch(() => []),
  ]);
  return FinancialEngine.calculatePersonalSummary(transactions, settlements, requireUuid(userId, "user id"));
}

export async function getVentureSummary(
  orgId: string,
): Promise<import("@/types").VentureSummary> {
  const transactions = await getTransactions(orgId);
  return FinancialEngine.calculateVentureSummary(transactions);
}

export async function getProjectFinanceSummary(
  orgId: string,
  projectId: string,
): Promise<import("@/types").ProjectFinanceSummary> {
  const [transactions, settlements] = await Promise.all([
    getTransactions(orgId),
    getSettlements(orgId).catch(() => []),
  ]);
  return FinancialEngine.calculateProjectSummary(
    transactions,
    settlements,
    requireUuid(projectId, "project id"),
  );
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
