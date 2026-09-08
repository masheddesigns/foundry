import type { Settlement, SettlementMethod, SettlementStatus } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError, toNumber } from "./errors";
import { getCurrentUser } from "./auth";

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
