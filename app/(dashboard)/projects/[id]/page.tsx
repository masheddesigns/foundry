"use client";

import { useState, use } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TaskDrawer } from "@/features/tasks/components/task-drawer";
import { NoteEditorModal } from "@/features/notes/components/note-editor-modal";
import { ActivityFeed } from "@/features/activity/components/activity-feed";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Project, Task, ProjectNote } from "@/types";
import {
  useProjects,
  useTransactions,
  useNotes,
  useTasks,
  useActivity,
  useUpdateTask,
  useDeleteTask,
  useDeleteNote,
} from "@/features/shared/hooks/use-org-data";
import { useOrg } from "@/components/org-context";
import { Layers, DollarSign, CheckSquare, FileText, Activity, Plus, Check, Trash2, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const projectId = resolvedParams.id;
  const { currentOrg } = useOrg();
  const currency = currentOrg?.currency || "INR";

  const { data: projects = [] } = useProjects(true);
  const { data: transactions = [] } = useTransactions();
  const { data: notes = [] } = useNotes(projectId);
  const { data: tasks = [] } = useTasks(projectId);
  const { data: activity = [] } = useActivity(projectId);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const deleteNote = useDeleteNote();

  const project = projects.find((p) => p.id === projectId) || projects[0];

  const [activeTab, setActiveTab] = useState<"overview" | "finance" | "tasks" | "notes" | "activity">("overview");

  const [isTaskOpen, setIsTaskOpen] = useState(false);
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [parentTaskId, setParentTaskId] = useState<string | null>(null);

  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deletingNote, setDeletingNote] = useState<ProjectNote | null>(null);

  const projectTransactions = transactions.filter((t) => t.project_id === project.id);

  let spent = 0;
  let funded = 0;
  projectTransactions.forEach((t) => {
    if (t.type === "expense") spent += t.amount;
    if (t.type === "funding" || t.type === "income") funded += t.amount;
  });

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;
  const inProgressTasks = tasks.filter((t) => t.status === "in_progress").length;

  const handleToggleTaskStatus = async (taskId: string, currentStatus: string) => {
    const nextStatus = currentStatus === "done" ? "todo" : "done";
    await updateTask.mutateAsync({ taskId, input: { status: nextStatus as Task["status"] } });
  };

  const handleConfirmDeleteTask = async () => {
    if (!deletingTask) return;
    await deleteTask.mutateAsync(deletingTask.id);
    setDeletingTask(null);
  };

  const handleConfirmDeleteNote = async () => {
    if (!deletingNote) return;
    await deleteNote.mutateAsync(deletingNote.id);
    setDeletingNote(null);
  };

  if (!project) {
    return (
      <div className="space-y-6 animate-fade-in pb-16">
        <div className="py-16 text-center text-xs text-muted-foreground">Project not found.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Back button & Header */}
      <div className="space-y-3">
        <Link href="/projects" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-medium">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
        </Link>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-2xl shadow shrink-0"
              style={{ backgroundColor: `${project.color}20`, borderColor: `${project.color}40` }}
            >
              {project.emoji}
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                {project.name}
              </h2>
              <p className="text-xs text-muted-foreground">Venture product hub & activity matrix</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-surface-muted p-1 border border-border">
        {[
          { id: "overview", label: "Overview", icon: Layers },
          { id: "finance", label: "Finance", icon: DollarSign },
          { id: "tasks", label: `Tasks (${totalTasks})`, icon: CheckSquare },
          { id: "notes", label: `Notes (${notes.length})`, icon: FileText },
          { id: "activity", label: "Activity", icon: Activity },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="space-y-5 animate-fade-in">
          <div className="grid grid-cols-3 gap-3">
            <div className="glass-card rounded-2xl p-4 border border-rose-500/20">
              <div className="text-[11px] text-muted-foreground font-medium">Spent</div>
              <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 font-numeric">{formatCurrency(spent, currency)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4 border border-blue-500/20">
              <div className="text-[11px] text-muted-foreground font-medium">Funded</div>
              <div className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400 font-numeric">{formatCurrency(funded, currency)}</div>
            </div>
            <div className="glass-card rounded-2xl p-4 border border-emerald-500/20">
              <div className="text-[11px] text-muted-foreground font-medium">Net Balance</div>
              <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400 font-numeric">{formatCurrency(funded - spent, currency)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <CheckSquare className="h-4 w-4 text-primary" /> Tasks Status
                </h3>
                <button
                  onClick={() => {
                    setParentTaskId(null);
                    setIsTaskOpen(true);
                  }}
                  className="text-xs text-primary hover:underline font-semibold"
                >
                  + Add Task
                </button>
              </div>
              <div className="flex items-center justify-around text-center pt-1">
                <div>
                  <div className="text-2xl font-extrabold text-foreground">{totalTasks}</div>
                  <div className="text-[10px] text-muted-foreground font-medium">Total</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{completedTasks}</div>
                  <div className="text-[10px] text-muted-foreground font-medium">Completed</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{inProgressTasks}</div>
                  <div className="text-[10px] text-muted-foreground font-medium">In Progress</div>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-accent" /> Project Notes
                </h3>
                <button onClick={() => setIsNoteOpen(true)} className="text-xs text-accent hover:underline font-semibold">
                  + New Note
                </button>
              </div>
              <div className="space-y-1.5 pt-1">
                {notes.slice(0, 2).map((n) => (
                  <div key={n.id} className="rounded-xl bg-surface-muted p-2.5 text-xs border border-border flex items-start justify-between">
                    <div>
                      <div className="font-bold text-foreground">{n.title}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">{n.content}</div>
                    </div>
                    <button
                      onClick={() => setDeletingNote(n)}
                      className="rounded p-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FINANCE TAB */}
      {activeTab === "finance" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3 animate-fade-in">
          <h3 className="text-sm font-bold text-foreground">Project Financial Ledger</h3>
          <div className="divide-y divide-border">
            {projectTransactions.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="text-xs font-bold text-foreground">{t.description || t.category}</div>
                  <div className="text-[11px] text-muted-foreground">{t.type.toUpperCase()} • {formatDate(t.transaction_date)}</div>
                </div>
                <div className={`font-numeric text-xs font-bold ${t.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {formatCurrency(t.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TASKS TAB */}
      {activeTab === "tasks" && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Project Tasks & Subtasks</h3>
            <button
              onClick={() => {
                setParentTaskId(null);
                setIsTaskOpen(true);
              }}
              className="flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow"
            >
              <Plus className="h-4 w-4" /> Add Task
            </button>
          </div>

          <div className="space-y-3">
            {tasks.map((task) => (
              <div key={task.id} className="glass-card rounded-2xl p-4 border border-border space-y-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-2.5">
                    <button
                      onClick={() => handleToggleTaskStatus(task.id, task.status)}
                      className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                        task.status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border"
                      }`}
                    >
                      {task.status === "done" && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <div>
                      <span className={`text-xs font-bold ${task.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>
                        {task.title}
                      </span>
                      {task.description && <p className="text-[11px] text-muted-foreground mt-0.5">{task.description}</p>}
                      {task.subtasks && task.subtasks.length > 0 && (
                        <div className="mt-2 space-y-1 pl-1">
                          {task.subtasks.map((st) => (
                            <div key={st.id} className="flex items-center gap-2 text-[11px]">
                              <span className="text-primary font-bold">└</span>
                              <span className={st.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}>
                                {st.title}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      task.priority === "urgent" ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-blue-500/20 text-primary"
                    }`}>
                      {task.priority}
                    </span>

                    <button
                      onClick={() => setDeletingTask(task)}
                      className="rounded p-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NOTES TAB */}
      {activeTab === "notes" && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Project Notes</h3>
            <button
              onClick={() => setIsNoteOpen(true)}
              className="flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground shadow"
            >
              <Plus className="h-4 w-4" /> New Note
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {notes.map((n) => (
              <div key={n.id} className="glass-card rounded-2xl p-5 border border-border space-y-2">
                <div className="flex items-start justify-between">
                  <div className="text-sm font-bold text-foreground">{n.title}</div>
                  <button onClick={() => setDeletingNote(n)} className="rounded p-1 text-muted-foreground hover:text-rose-600">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="text-xs text-muted-foreground whitespace-pre-wrap font-mono">{n.content}</div>
                <div className="text-[10px] text-muted-foreground pt-2 border-t border-border">
                  By {n.author_name} • {formatDate(n.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVITY TAB */}
      {activeTab === "activity" && (
        <div className="glass-card rounded-2xl p-5 border border-border animate-fade-in">
          <ActivityFeed items={activity} />
        </div>
      )}

      <TaskDrawer
        isOpen={isTaskOpen}
        projectId={project.id}
        parentTaskId={parentTaskId}
        onClose={() => setIsTaskOpen(false)}
        onSaved={() => setIsTaskOpen(false)}
      />

      <NoteEditorModal
        isOpen={isNoteOpen}
        projectId={project.id}
        onClose={() => setIsNoteOpen(false)}
        onSaved={() => setIsNoteOpen(false)}
      />

      <ConfirmDialog
        isOpen={deletingTask !== null}
        title="Delete Task?"
        description={deletingTask ? `Are you sure you want to delete task "${deletingTask.title}"?` : ""}
        confirmLabel="Delete Task"
        variant="destructive"
        onConfirm={handleConfirmDeleteTask}
        onClose={() => setDeletingTask(null)}
      />

      <ConfirmDialog
        isOpen={deletingNote !== null}
        title="Delete Note?"
        description={deletingNote ? `Are you sure you want to delete note "${deletingNote.title}"?` : ""}
        confirmLabel="Delete Note"
        variant="destructive"
        onConfirm={handleConfirmDeleteNote}
        onClose={() => setDeletingNote(null)}
      />
    </div>
  );
}
