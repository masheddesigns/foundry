"use client";

import { useState, use } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TaskDrawer } from "@/features/tasks/components/task-drawer";
import { NoteEditorModal } from "@/features/notes/components/note-editor-modal";
import { ActivityFeed } from "@/features/activity/components/activity-feed";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Project, Task, ProjectNote, Settlement } from "@/types";
import {
  useProjects,
  useTransactions,
  useSettlements,
  useNotes,
  useTasks,
  useActivity,
  useUpdateTask,
  useDeleteTask,
  useDeleteNote,
} from "@/features/shared/hooks/use-org-data";
import { useOrg } from "@/components/org-context";
import { Layers, DollarSign, CheckSquare, FileText, Activity, Plus, Check, Trash2, ArrowLeft, Edit3, ListChecks, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const projectId = resolvedParams.id;
  const { currentOrg } = useOrg();
  const currency = currentOrg?.currency || "INR";

  const { data: projects = [] } = useProjects(true);
  const { data: transactions = [] } = useTransactions();
  const { data: settlements = [] } = useSettlements();
  const { data: notes = [], isError: notesError, isFetching: notesFetching, refetch: refetchNotes } = useNotes(projectId);
  const { data: tasks = [], isLoading: tasksLoading, isError: tasksError, refetch: refetchTasks } = useTasks(projectId);
  const { data: activity = [] } = useActivity(projectId);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const deleteNote = useDeleteNote();

  const project = projects.find((p) => p.id === projectId);

  const [activeTab, setActiveTab] = useState<"overview" | "finance" | "tasks" | "notes" | "activity">("overview");

  const [isTaskOpen, setIsTaskOpen] = useState(false);
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [parentTaskId, setParentTaskId] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingNote, setEditingNote] = useState<ProjectNote | null>(null);

  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deletingNote, setDeletingNote] = useState<ProjectNote | null>(null);

  if (!project) {
    return (
      <div className="space-y-6 animate-fade-in pb-16">
        <div className="glass-card rounded-2xl p-8 border border-border text-center space-y-3">
          <div className="text-3xl">🔍</div>
          <div>
            <div className="text-sm font-bold text-foreground">Project not found</div>
            <div className="text-xs text-muted-foreground mt-1">
              This project doesn&apos;t exist or you don&apos;t have access to it.
            </div>
          </div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
          </Link>
        </div>
      </div>
    );
  }

  const projectTransactions = transactions.filter((t) => t.project_id === project.id);

  let revenue = 0;
  let funding = 0;
  let spent = 0;
  projectTransactions.forEach((t) => {
    if (t.type === "income") revenue += t.amount;
    if (t.type === "funding") funding += t.amount;
    if (t.type === "expense") spent += t.amount;
  });
  const netPosition = revenue + funding - spent;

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
              <p className="text-xs text-muted-foreground">Tasks, notes, events and finances for this project</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x">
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
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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
          {/* Project Financial Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <div className="glass-card rounded-2xl p-3 sm:p-4 border border-rose-500/20 min-w-0">
              <div className="text-[11px] text-muted-foreground font-medium">Spent</div>
              <div className="mt-1 text-base sm:text-lg font-bold text-rose-600 dark:text-rose-400 font-numeric truncate">{formatCurrency(spent, currency)}</div>
            </div>
            <div className="glass-card rounded-2xl p-3 sm:p-4 border border-purple-500/20 min-w-0">
              <div className="text-[11px] text-muted-foreground font-medium">Funding</div>
              <div className="mt-1 text-base sm:text-lg font-bold text-purple-600 dark:text-purple-400 font-numeric truncate">{formatCurrency(funding, currency)}</div>
            </div>
            <div className="glass-card rounded-2xl p-3 sm:p-4 border border-emerald-500/20 min-w-0">
              <div className="text-[11px] text-muted-foreground font-medium">Revenue</div>
              <div className="mt-1 text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 font-numeric truncate">{formatCurrency(revenue, currency)}</div>
            </div>
            <div className="glass-card rounded-2xl p-3 sm:p-4 border border-border min-w-0">
              <div className="text-[11px] text-muted-foreground font-medium">Net Position</div>
              <div className={`mt-1 text-base sm:text-lg font-bold font-numeric truncate ${netPosition >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {netPosition >= 0 ? "+" : ""}{formatCurrency(netPosition, currency)}
              </div>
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
                  <FileText className="h-4 w-4 text-accent" /> Recent Notes
                </h3>
                <button onClick={() => { setEditingNote(null); setIsNoteOpen(true); }} className="text-xs text-accent hover:underline font-semibold">
                  + New Note
                </button>
              </div>
              {notes.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No notes added yet. Capture project specs or decisions.
                </div>
              ) : (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* FINANCE TAB */}
      {activeTab === "finance" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Project Financial Ledger</h3>
            <span className="text-xs text-muted-foreground font-numeric font-bold">
              {projectTransactions.length} transaction{projectTransactions.length === 1 ? "" : "s"}
            </span>
          </div>

          {projectTransactions.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground font-medium space-y-1">
              <DollarSign className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <div className="font-bold text-foreground">No project transactions yet</div>
              <div>Use Quick Add (+) to record an expense or revenue for this project.</div>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {projectTransactions.map((t) => {
                const label =
                  t.type === "income"
                    ? "Revenue"
                    : t.type === "funding"
                    ? "Founder Funding"
                    : t.type === "transfer"
                    ? "Transfer"
                    : "Expense";

                const isPositive = t.type === "income" || t.type === "funding";
                const txSettlements = settlements.filter((s) => s.transaction_id === t.id);
                const totalSettled = txSettlements
                  .filter((s) => s.status === "confirmed")
                  .reduce((sum, s) => sum + s.amount, 0);
                const hasSplits = t.splits && t.splits.length > 1;

                return (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground truncate">{t.description || t.category}</span>
                        <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                          t.type === "income"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : t.type === "funding"
                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                        }`}>
                          {label}
                        </span>
                        {hasSplits && (
                          <span className="rounded bg-amber-500/10 px-1.5 py-0.2 text-[9px] font-extrabold uppercase text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            Split {t.splits?.length || 0}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatDate(t.transaction_date)} • {t.category}
                        {hasSplits && (
                          <span className="ml-2">
                            {totalSettled > 0 ? `${formatCurrency(totalSettled, currency)} settled` : "Awaiting settlements"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={`font-numeric text-xs font-bold shrink-0 ${
                      t.type === "expense" ? "text-rose-600 dark:text-rose-400" : isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                    }`}>
                      {t.type === "expense" ? "-" : "+"}{formatCurrency(t.amount, currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
                setEditingTask(null);
                setIsTaskOpen(true);
              }}
              className="flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow"
            >
              <Plus className="h-4 w-4" /> Add Task
            </button>
          </div>

          {tasksLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 rounded-2xl bg-surface-muted animate-pulse border border-border" />
              ))}
            </div>
          ) : tasksError ? (
            <div className="glass-card rounded-2xl p-8 border border-border text-center space-y-3">
              <div className="text-xs text-muted-foreground">Couldn&apos;t load tasks.</div>
              <button
                onClick={() => refetchTasks()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          ) : tasks.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 border border-border text-center space-y-2">
              <CheckSquare className="mx-auto h-8 w-8 text-primary" />
              <div className="text-xs font-bold text-foreground">No tasks yet</div>
              <div className="text-xs text-muted-foreground">
                Break this venture into tasks and subtasks to track progress.
              </div>
            </div>
          ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const subtaskTotal = task.subtask_count ?? task.subtasks?.length ?? 0;
              const subtaskDone = task.subtasks_done ?? task.subtasks?.filter((s) => s.status === "done").length ?? 0;
              const allSubtasksDone = subtaskTotal > 0 && subtaskDone === subtaskTotal;
              return (
                <div key={task.id} className="glass-card rounded-2xl p-4 border border-border space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-2.5">
                      <button
                        onClick={() => handleToggleTaskStatus(task.id, task.status)}
                        aria-label={task.status === "done" ? `Mark ${task.title} as to do` : `Mark ${task.title} as done`}
                        className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded border transition-colors ${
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
                        {subtaskTotal > 0 && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 w-24 rounded-full bg-surface overflow-hidden border border-border">
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                                style={{ width: `${(subtaskDone / subtaskTotal) * 100}%` }}
                              />
                            </div>
                            <span className={`text-[10px] font-bold ${allSubtasksDone ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                              {subtaskDone}/{subtaskTotal} subtasks
                            </span>
                          </div>
                        )}
                        {allSubtasksDone && task.status !== "done" && (
                          <button
                            onClick={() => updateTask.mutateAsync({ taskId: task.id, input: { status: "done" } })}
                            className="mt-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                          >
                            All subtasks done — mark complete
                          </button>
                        )}
                        {task.subtasks && task.subtasks.length > 0 && (
                          <div className="mt-2 space-y-1.5 pl-1">
                            {task.subtasks.map((st) => (
                              <div key={st.id} className="flex items-center gap-2 text-[11px]">
                                <span className="text-primary font-bold shrink-0">└</span>
                                <button
                                  onClick={() => updateTask.mutateAsync({ taskId: st.id, input: { status: st.status === "done" ? "todo" : "done" } })}
                                  aria-label={st.status === "done" ? `Mark ${st.title} as to do` : `Mark ${st.title} as done`}
                                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                    st.status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border hover:border-emerald-500"
                                  }`}
                                >
                                  {st.status === "done" && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                                </button>
                                <span className={st.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}>
                                  {st.title}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        task.priority === "urgent" ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-blue-500/20 text-primary"
                      }`}>
                        {task.priority}
                      </span>

                      <button
                        onClick={() => { setEditingTask(task); setIsTaskOpen(true); }}
                        aria-label={`Edit ${task.title}`}
                        className="rounded p-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => { setParentTaskId(task.id); setEditingTask(null); setIsTaskOpen(true); }}
                        aria-label={`Add subtask to ${task.title}`}
                        className="rounded p-1.5 text-muted-foreground hover:text-primary"
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => setDeletingTask(task)}
                        aria-label={`Delete ${task.title}`}
                        className="rounded p-1.5 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* NOTES TAB */}
      {activeTab === "notes" && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Project Notes</h3>
            <button
              onClick={() => { setEditingNote(null); setIsNoteOpen(true); }}
              className="flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground shadow"
            >
              <Plus className="h-4 w-4" /> New Note
            </button>
          </div>

          {notesError ? (
            <div className="glass-card rounded-2xl p-8 border border-border text-center space-y-3">
              <div className="text-xs text-muted-foreground">Couldn&apos;t load notes.</div>
              <button
                onClick={() => refetchNotes()}
                disabled={notesFetching}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${notesFetching ? "animate-spin" : ""}`} /> Retry
              </button>
            </div>
          ) : notes.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 border border-border text-center space-y-2">
              <FileText className="mx-auto h-8 w-8 text-accent" />
              <div className="text-xs font-bold text-foreground">No notes yet</div>
              <div className="text-xs text-muted-foreground">
                Capture decisions, meeting takeaways and architecture notes. Add your first note to get started.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {notes.map((n) => (
                <div key={n.id} className="glass-card rounded-2xl p-5 border border-border space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="text-sm font-bold text-foreground">{n.title}</div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => { setEditingNote(n); setIsNoteOpen(true); }}
                        aria-label={`Edit ${n.title}`}
                        className="rounded p-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => setDeletingNote(n)} aria-label={`Delete ${n.title}`} className="rounded p-1.5 text-muted-foreground hover:text-rose-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground whitespace-pre-wrap font-mono break-words">{n.content}</div>
                  <div className="text-[10px] text-muted-foreground pt-2 border-t border-border">
                    By {n.author_name} • {formatDate(n.created_at)}
                    {n.updated_at && n.updated_at !== n.created_at && <span> • Updated {formatDate(n.updated_at)}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACTIVITY TAB */}
      {activeTab === "activity" && (
        <div className="glass-card rounded-2xl p-5 border border-border animate-fade-in">
          <ActivityFeed items={activity} />
        </div>
      )}

      <TaskDrawer
        key={`${isTaskOpen ? "open" : "closed"}-${editingTask?.id ?? parentTaskId ?? "new"}`}
        isOpen={isTaskOpen}
        projectId={project.id}
        parentTaskId={parentTaskId}
        editingTask={editingTask}
        candidateParents={tasks.filter((t) => !t.parent_task_id)}
        onClose={() => { setIsTaskOpen(false); setEditingTask(null); }}
        onSaved={() => { setIsTaskOpen(false); setEditingTask(null); }}
      />

      <NoteEditorModal
        key={`${isNoteOpen ? "open" : "closed"}-${editingNote?.id ?? "new"}`}
        isOpen={isNoteOpen}
        projectId={project.id}
        editingNote={editingNote}
        onClose={() => { setIsNoteOpen(false); setEditingNote(null); }}
        onSaved={() => { setIsNoteOpen(false); setEditingNote(null); }}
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
