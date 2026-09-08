import type { Task } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";
import { mapTask } from "./mappers";
import { getCurrentUser } from "./auth";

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
