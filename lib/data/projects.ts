import type { Project, ProjectNote } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";
import { mapNote, mapProject } from "./mappers";
import { getCurrentUser } from "./auth";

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
