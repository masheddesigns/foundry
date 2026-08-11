"use client";

import { useState, useEffect, useRef } from "react";
import { Task, TaskStatus, TaskPriority } from "@/types";
import { X, CheckSquare, Plus, Check, Trash2, ListChecks } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import {
  useOrgMembers,
  membersToProfiles,
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
} from "@/features/shared/hooks/use-org-data";

interface TaskDrawerProps {
  isOpen: boolean;
  projectId: string;
  parentTaskId?: string | null;
  editingTask?: Task | null;
  candidateParents?: Task[];
  onClose: () => void;
  onSaved: () => void;
}

export function TaskDrawer({ isOpen, projectId, parentTaskId, editingTask, candidateParents, onClose, onSaved }: TaskDrawerProps) {
  const { data: members = [] } = useOrgMembers();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const panelRef = useRef<HTMLDivElement>(null);
  const profiles = membersToProfiles(members);

  const isEdit = !!editingTask;
  const initialSubtasks = (editingTask?.subtasks ?? []) as Task[];

  const [title, setTitle] = useState(editingTask?.title ?? "");
  const [description, setDescription] = useState(editingTask?.description ?? "");
  const [priority, setPriority] = useState<TaskPriority>(editingTask?.priority ?? "medium");
  const [status, setStatus] = useState<TaskStatus>(editingTask?.status ?? "todo");
  const [assigneeId, setAssigneeId] = useState<string>(editingTask?.assignee_id ?? profiles[0]?.id ?? "");
  const [parentId, setParentId] = useState<string>(parentTaskId ?? "");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [createSubtasks, setCreateSubtasks] = useState<string[]>([]);
  const [localSubtasks, setLocalSubtasks] = useState<Task[]>(initialSubtasks);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useFocusTrap(isOpen, panelRef);

  if (!isOpen) return null;

  const handleAddSubtask = () => {
    if (!subtaskTitle.trim()) return;
    setCreateSubtasks([...createSubtasks, subtaskTitle.trim()]);
    setSubtaskTitle("");
  };

  const handleToggleSubtask = async (subtask: Task) => {
    const next = subtask.status === "done" ? "todo" : "done";
    setLocalSubtasks((prev) => prev.map((s) => (s.id === subtask.id ? { ...s, status: next } : s)));
    try {
      await updateTask.mutateAsync({ taskId: subtask.id, input: { status: next } });
    } catch (err) {
      console.error("Failed to toggle subtask:", err);
      setLocalSubtasks((prev) => prev.map((s) => (s.id === subtask.id ? { ...s, status: subtask.status } : s)));
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    setLocalSubtasks((prev) => prev.filter((s) => s.id !== subtaskId));
    try {
      await deleteTask.mutateAsync(subtaskId);
    } catch (err) {
      console.error("Failed to delete subtask:", err);
    }
  };

  const handleAddSubtaskToExisting = async () => {
    if (!subtaskTitle.trim()) return;
    try {
      const created = await createTask.mutateAsync({
        project_id: projectId,
        parent_task_id: editingTask!.id,
        title: subtaskTitle.trim(),
        status: "todo",
        priority: "medium",
        assignee_id: assigneeId || null,
      });
      setLocalSubtasks((prev) => [...prev, created]);
      setSubtaskTitle("");
    } catch (err) {
      console.error("Failed to add subtask:", err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);

    try {
      if (isEdit && editingTask) {
        await updateTask.mutateAsync({
          taskId: editingTask.id,
          input: {
            title: title.trim(),
            description: description || null,
            status,
            priority,
            assignee_id: assigneeId || null,
          },
        });
      } else {
        const created = await createTask.mutateAsync({
          project_id: projectId,
          parent_task_id: parentId || null,
          title: title.trim(),
          description: description || null,
          status: "todo",
          priority,
          assignee_id: assigneeId || null,
        });

        for (const st of createSubtasks) {
          await createTask.mutateAsync({
            project_id: projectId,
            parent_task_id: created.id,
            title: st,
            status: "todo",
            priority: "medium",
            assignee_id: assigneeId || null,
          });
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to save task:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const doneCount = localSubtasks.filter((s) => s.status === "done").length;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-border/80 dark:border-white/10 shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden cursor-default"
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit task" : "Add task"}
      >
        <div className="w-12 h-1.5 rounded-full bg-border/60 mx-auto mt-2.5 sm:hidden shrink-0" />

        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 shrink-0 bg-surface/90 backdrop-blur-md">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-primary" /> {isEdit ? "Edit Task" : parentTaskId ? "Add Subtask" : "Add Task"}
          </h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Task Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Configure Supabase RLS policies"
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">{isEdit ? "Status" : "Assignee"}</label>
                {isEdit ? (
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                ) : (
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {profiles.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {isEdit ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Assignee</label>
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {profiles.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Parent Task</label>
                  <input
                    type="text"
                    disabled
                    value={editingTask?.parent_task_id ? "Assigned" : "None (top-level)"}
                    className="mt-1 w-full rounded-xl bg-surface-muted border border-border p-2 text-xs text-muted-foreground cursor-not-allowed opacity-75"
                  />
                </div>
              </div>
            ) : (
              !parentTaskId && (
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Parent Task (optional)</label>
                  <select
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">None (top-level task)</option>
                    {(candidateParents ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        └ Subtask of: {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              )
            )}

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes..."
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            {isEdit && editingTask && (
              <div className="space-y-2 rounded-xl bg-surface-muted p-3 border border-border">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <ListChecks className="h-3.5 w-3.5 text-primary" /> Subtasks
                  </label>
                  {localSubtasks.length > 0 && (
                    <span className="text-[11px] font-bold text-muted-foreground">
                      {doneCount}/{localSubtasks.length} done
                    </span>
                  )}
                </div>

                {localSubtasks.length > 0 && (
                  <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${(doneCount / localSubtasks.length) * 100}%` }}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  {localSubtasks.map((st) => (
                    <div key={st.id} className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => handleToggleSubtask(st)}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          st.status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border"
                        }`}
                      >
                        {st.status === "done" && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>
                      <span className={`flex-1 ${st.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>
                        {st.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubtask(st.id)}
                        className="rounded p-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSubtaskToExisting();
                      }
                    }}
                    placeholder="Add a subtask..."
                    className="flex-1 rounded-lg bg-surface border border-border p-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtaskToExisting}
                    disabled={!subtaskTitle.trim()}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {!isEdit && !parentTaskId && (
              <div className="space-y-2 rounded-xl bg-surface-muted p-3 border border-border">
                <label className="text-xs font-semibold text-foreground">Add Subtasks (2-Level Tree)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                    placeholder="e.g. Test dark mode"
                    className="flex-1 rounded-lg bg-surface border border-border p-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {createSubtasks.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {createSubtasks.map((st, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-foreground pl-2">
                        <span className="text-primary font-bold">└</span> {st}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
            <button
              type="submit"
              disabled={isSaving || !title.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all disabled:opacity-50"
            >
              {isEdit ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
