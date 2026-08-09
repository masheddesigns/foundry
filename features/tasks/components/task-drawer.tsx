"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { TaskStatus, TaskPriority, Profile } from "@/types";
import { X, CheckSquare, Plus } from "lucide-react";

interface TaskDrawerProps {
  isOpen: boolean;
  projectId: string;
  parentTaskId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export function TaskDrawer({ isOpen, projectId, parentTaskId, onClose, onSaved }: TaskDrawerProps) {
  const profiles: Profile[] = MockStore.getProfiles();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeId, setAssigneeId] = useState<string>(profiles[0]?.id || "");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleAddSubtask = () => {
    if (!subtaskTitle.trim()) return;
    setSubtasks([...subtasks, subtaskTitle.trim()]);
    setSubtaskTitle("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);

    const currentProf = MockStore.getCurrentProfile();
    const formattedSubtasks = subtasks.map((st, idx) => ({
      id: `sub_${Date.now()}_${idx}`,
      organization_id: MockStore.getSelectedOrgId(),
      project_id: projectId,
      parent_task_id: "",
      title: st,
      status: "todo" as TaskStatus,
      priority: "medium" as TaskPriority,
      assignee_id: assigneeId,
      created_by: currentProf?.id || "usr_current",
      created_at: new Date().toISOString(),
    }));

    MockStore.addTask({
      project_id: projectId,
      parent_task_id: parentTaskId || null,
      title: title.trim(),
      description: description || null,
      status: "todo",
      priority,
      assignee_id: assigneeId || null,
      assignee_name: profiles.find((p) => p.id === assigneeId)?.name,
      created_by: currentProf?.id || "usr_current",
      subtasks: formattedSubtasks,
    });

    setTitle("");
    setDescription("");
    setSubtasks([]);
    setIsSaving(false);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-border p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-primary" /> {parentTaskId ? "Add Subtask" : "Add Task"}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className="text-xs font-semibold text-muted-foreground">Assignee</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {profiles.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    👤 {pr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!parentTaskId && (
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

              {subtasks.length > 0 && (
                <div className="space-y-1 pt-1">
                  {subtasks.map((st, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-foreground pl-2">
                      <span className="text-primary font-bold">└</span> {st}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all"
          >
            Create Task
          </button>
        </form>
      </div>
    </div>
  );
}
