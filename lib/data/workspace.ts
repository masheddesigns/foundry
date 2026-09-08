import type { ActivityItem, ExportBatch, ExportType } from "@/types";
import { supabase } from "../supabase-client";
import { requireUuid, toFoundryError } from "./errors";
import { mapActivity, mapExportBatch } from "./mappers";
import { getCurrentUser } from "./auth";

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
