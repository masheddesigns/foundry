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

    const formattedSubtasks = subtasks.map((st, idx) => ({
      id: `sub_${Date.now()}_${idx}`,
      organization_id: MockStore.getSelectedOrgId(),
      project_id: projectId,
      parent_task_id: "", // Will be assigned by store
      title: st,
      status: "todo" as TaskStatus,
      priority: "medium" as TaskPriority,
      assignee_id: assigneeId,
      created_by: "usr_1",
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
      created_by: "usr_1",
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in">
      <div className="glass-card w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-white/15 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-blue-400" /> {parentTaskId ? "Add Subtask" : "Add Task"}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Task Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Configure Supabase RLS policies"
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-400">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400">Assignee</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {profiles.map((pr) => (
                  <option key={pr.id} value={pr.id} className="bg-slate-900 text-white">
                    👤 {pr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!parentTaskId && (
            <div className="space-y-2 rounded-xl bg-slate-900/60 p-3 border border-white/10">
              <label className="text-xs font-semibold text-slate-300">Add Subtasks (2-Level Tree)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  placeholder="e.g. Test dark mode"
                  className="flex-1 rounded-lg bg-slate-950/80 border border-white/10 p-2 text-xs text-white placeholder-slate-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {subtasks.length > 0 && (
                <div className="space-y-1 pt-1">
                  {subtasks.map((st, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-300 pl-2">
                      <span className="text-blue-400">└</span> {st}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-500/30 hover:bg-blue-500 transition-all"
          >
            Create Task
          </button>
        </form>
      </div>
    </div>
  );
}
