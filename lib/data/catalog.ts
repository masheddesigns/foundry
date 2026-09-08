import type { AccountMapping, Category, TransactionType } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";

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
