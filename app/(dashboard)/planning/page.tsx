"use client";

import { useMemo, useState } from "react";
import { EventDrawer } from "@/features/calendar/components/event-drawer";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { QuickAddSheet } from "@/components/quick-add-sheet";
import { useHydrated } from "@/hooks/use-hydrated";
import { CalendarEvent, Task, ProjectNote } from "@/types";
import {
  useCalendarEvents,
  useDeleteCalendarEvent,
  useProjects,
  useTasks,
  useAllNotes,
  useUpdateTask,
  useCreateTask,
  useDeleteTask,
} from "@/features/shared/hooks/use-org-data";
import { CalendarDays, Plus, Trash2, Check, ListTodo, StickyNote, Calendar, RefreshCw, ChevronDown, ChevronRight } from "lucide-react";

type PlanningTab = "all" | "events" | "tasks" | "notes";

function toLocalDateKey(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function PlanningPage() {
  const mounted = useHydrated();
  const [activeTab, setActiveTab] = useState<PlanningTab>("all");
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateKey(new Date().toISOString()));
  const [isEventOpen, setIsEventOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<CalendarEvent | null>(null);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(new Set());
  const [newSubtaskInputs, setNewSubtaskInputs] = useState<Record<string, string>>({});

  const { data: events = [], isLoading: eventsLoading, isError: eventsError, refetch: refetchEvents } = useCalendarEvents();
  const { data: tasks = [], isLoading: tasksLoading, isError: tasksError, refetch: refetchTasks } = useTasks();
  const { data: notes = [], isLoading: notesLoading, isError: notesError, refetch: refetchNotes } = useAllNotes();
  const { data: projects = [] } = useProjects();
  const deleteCalendarEvent = useDeleteCalendarEvent();
  const updateTask = useUpdateTask();
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const dayEvents = useMemo(
    () => events.filter((e) => toLocalDateKey(e.start_at) === selectedDate).sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [events, selectedDate]
  );
  const todayKey = toLocalDateKey(new Date().toISOString());
  const dayTasks = useMemo(
    () => tasks.filter((t) => {
      if (t.parent_task_id) return false;
      if (!t.due_date) return selectedDate === todayKey;
      return toLocalDateKey(t.due_date) === selectedDate;
    }),
    [tasks, selectedDate, todayKey]
  );
  const dayNotes = useMemo(
    () => notes.filter((n) => toLocalDateKey(n.created_at) === selectedDate),
    [notes, selectedDate]
  );

  const allTimeline = useMemo(() => {
    const items: { kind: "event" | "task" | "note"; time: number; data: CalendarEvent | Task | ProjectNote }[] = [];
    dayEvents.forEach((e) => items.push({ kind: "event", time: new Date(e.start_at).getTime(), data: e }));
    dayTasks.forEach((t) => items.push({ kind: "task", time: t.due_date ? new Date(t.due_date).getTime() : (t.created_at ? new Date(t.created_at).getTime() : 0), data: t }));
    dayNotes.forEach((n) => items.push({ kind: "note", time: new Date(n.created_at).getTime(), data: n }));
    items.sort((a, b) => a.time - b.time);
    return items;
  }, [dayEvents, dayTasks, dayNotes]);

  const handleConfirmDeleteEvent = async () => {
    if (!deletingEvent) return;
    try {
      await deleteCalendarEvent.mutateAsync(deletingEvent.id);
      setDeletingEvent(null);
    } catch (err) {
      console.error("Failed to delete calendar event:", err);
    }
  };

  const quickAddKind = activeTab === "events" ? "event" : activeTab === "tasks" ? "task" : activeTab === "notes" ? "note" : "event";

  const TAB_OPTIONS: { id: PlanningTab; label: string; icon: typeof Calendar }[] = [
    { id: "all", label: "All", icon: CalendarDays },
    { id: "events", label: `Events (${dayEvents.length})`, icon: Calendar },
    { id: "tasks", label: `Tasks (${dayTasks.length})`, icon: ListTodo },
    { id: "notes", label: `Notes (${dayNotes.length})`, icon: StickyNote },
  ];

  const renderEventRow = (evt: CalendarEvent) => {
    const project = evt.project_id ? projectMap.get(evt.project_id) : null;
    const start = new Date(evt.start_at);
    const end = new Date(evt.end_at);
    return (
      <div key={evt.id} className="flex items-start justify-between gap-2 py-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex flex-col items-center justify-center rounded-xl bg-surface-muted border border-border px-3 py-2 text-center min-w-[54px] shrink-0">
            <span className="text-[10px] uppercase font-bold text-primary">
              {start.toLocaleString("default", { month: "short" })}
            </span>
            <span className="text-base font-extrabold text-foreground">{start.getDate()}</span>
          </div>
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-bold text-foreground flex items-center gap-2 truncate">
              {evt.title}
              {evt.sync_status === "synced" ? (
                <span className="shrink-0 flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <Check className="h-3 w-3" /> Google
                </span>
              ) : evt.sync_status === "sync_error" ? (
                <span className="shrink-0 flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  Sync error
                </span>
              ) : evt.sync_status === "pending_sync" ? (
                <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  Pending sync
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground border border-border">
                  Foundry only
                </span>
              )}
            </div>
            {evt.description && <p className="text-xs text-muted-foreground truncate">{evt.description}</p>}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {project && (
                <span className="flex items-center gap-1 text-foreground font-medium">
                  {project.emoji} {project.name}
                </span>
              )}
              <span>•</span>
              <span suppressHydrationWarning>
                {mounted
                  ? `${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setDeletingEvent(evt)}
          className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          title="Delete event"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  const renderTaskRow = (task: Task) => {
    const project = task.project_id ? projectMap.get(task.project_id) : null;
    const subtasks = task.subtasks ?? [];
    const subtaskTotal = task.subtask_count ?? subtasks.length;
    const subtaskDone = task.subtasks_done ?? subtasks.filter((s) => s.status === "done").length;
    const isExpanded = expandedTaskIds.has(task.id);
    const newSubtaskTitle = newSubtaskInputs[task.id] || "";

    const toggleExpand = () => {
      setExpandedTaskIds((prev) => {
        const next = new Set(prev);
        if (next.has(task.id)) {
          next.delete(task.id);
        } else {
          next.add(task.id);
        }
        return next;
      });
    };

    const handleAddInlineSubtask = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newSubtaskTitle.trim()) return;

      const targetProjectId = task.project_id || projects[0]?.id;
      if (!targetProjectId) return;

      try {
        await createTask.mutateAsync({
          project_id: targetProjectId,
          parent_task_id: task.id,
          title: newSubtaskTitle.trim(),
          status: "todo",
          priority: "medium",
        });
        setNewSubtaskInputs((prev) => ({ ...prev, [task.id]: "" }));
        if (!expandedTaskIds.has(task.id)) {
          setExpandedTaskIds((prev) => new Set(prev).add(task.id));
        }
      } catch (err) {
        console.error("Failed to create subtask:", err);
      }
    };

    return (
      <div key={task.id} className="py-3 space-y-2 border-b border-border/60 last:border-0">
        {/* Parent Task Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <button
              onClick={() => updateTask.mutateAsync({ taskId: task.id, input: { status: task.status === "done" ? "todo" : "done" } })}
              aria-label={task.status === "done" ? `Mark ${task.title} as to do` : `Mark ${task.title} as done`}
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                task.status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border hover:border-emerald-500"
              }`}
            >
              {task.status === "done" && <Check className="h-3 w-3 stroke-[3]" />}
            </button>

            <div className="min-w-0 flex-1">
              <div className={`text-xs font-bold truncate ${task.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>
                {task.title}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                {!task.due_date && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">No due date</span>
                )}
                {project && (
                  <span className="flex items-center gap-1 font-medium text-foreground">
                    {project.emoji} {project.name}
                  </span>
                )}
                {task.assignee_name && <span>• {task.assignee_name}</span>}

                {/* Collapsible Subtask Badge / Toggle Button */}
                <button
                  type="button"
                  onClick={toggleExpand}
                  className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                    subtaskTotal > 0
                      ? isExpanded
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "bg-surface-muted text-muted-foreground hover:text-foreground border border-border"
                      : "text-muted-foreground hover:text-primary"
                  }`}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span>
                    {subtaskTotal > 0 ? `${subtaskDone}/${subtaskTotal} subtasks` : "+ Add subtask"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
              task.priority === "urgent" ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-blue-500/20 text-primary"
            }`}>
              {task.priority}
            </span>
          </div>
        </div>

        {/* Collapsible Subtasks Section */}
        {isExpanded && (
          <div className="ml-6 pl-3 border-l-2 border-primary/30 space-y-2 pt-1 pb-1 animate-fade-in">
            {/* Subtask Items */}
            {subtasks.length > 0 && (
              <div className="space-y-1.5">
                {subtasks.map((st) => (
                  <div key={st.id} className="flex items-center justify-between gap-2 text-xs group bg-surface-muted/50 rounded-lg p-2 border border-border/40 hover:bg-surface-muted transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        onClick={() => updateTask.mutateAsync({ taskId: st.id, input: { status: st.status === "done" ? "todo" : "done" } })}
                        aria-label={st.status === "done" ? `Mark ${st.title} as to do` : `Mark ${st.title} as done`}
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                          st.status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border hover:border-emerald-500"
                        }`}
                      >
                        {st.status === "done" && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </button>

                      <span className={`text-[11px] font-medium truncate ${st.status === "done" ? "line-through text-muted-foreground" : "text-foreground"}`}>
                        {st.title}
                      </span>

                      {st.assignee_name && (
                        <span className="text-[10px] text-muted-foreground">• {st.assignee_name}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteTask.mutateAsync(st.id)}
                      className="p-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-all rounded"
                      title="Delete subtask"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add Subtask Form */}
            <form onSubmit={handleAddInlineSubtask} className="flex items-center gap-1.5 pt-0.5">
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskInputs((prev) => ({ ...prev, [task.id]: e.target.value }))}
                placeholder="+ Type subtask and press Enter..."
                className="flex-1 rounded-lg bg-surface border border-border px-2.5 py-1 text-[11px] text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
              {newSubtaskTitle.trim() && (
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-2.5 py-1 text-[10px] font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors shrink-0"
                >
                  Add
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    );
  };

  const renderNoteRow = (note: ProjectNote) => {
    const project = note.project_id ? projectMap.get(note.project_id) : null;
    return (
      <div key={note.id} className="py-3 min-w-0">
        <div className="text-xs font-bold text-foreground flex items-center gap-2">
          <StickyNote className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" /> {note.title}
        </div>
        {note.content && <p className="text-[11px] text-muted-foreground truncate mt-0.5">{note.content}</p>}
        <div className="text-[10px] text-muted-foreground mt-1">
          By {note.author_name} {project ? `• ${project.emoji} ${project.name}` : ""}
        </div>
      </div>
    );
  };

  const dayCount = dayEvents.length + dayTasks.length + dayNotes.length;

  return (
    <div className="space-y-5 animate-fade-in pb-16 overflow-x-hidden min-w-0" suppressHydrationWarning>
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" /> Planning & Schedule
          </h2>
          <p className="text-xs text-muted-foreground">Team events, tasks and notes for the day</p>
        </div>

        <button
          onClick={() => setIsQuickAddOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow hover:bg-blue-600 transition-all"
        >
          <Plus className="h-4 w-4" /> Quick Add
        </button>
      </div>

      {/* Date selector */}
      <div className="glass-card rounded-2xl p-4 border border-border flex flex-col sm:flex-row sm:items-center gap-3">
        <label className="text-xs font-semibold text-muted-foreground">Planning Day</label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
          className="rounded-xl bg-surface border border-border p-2.5 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
        />
        <div className="text-[11px] text-muted-foreground">
          <span className="font-bold text-foreground">{dayCount}</span> item{dayCount === 1 ? "" : "s"} on this day
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x">
        {TAB_OPTIONS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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

      {/* Day panel */}
      {activeTab === "all" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" /> {selectedDate}
            </div>
            <span className="text-[11px] text-muted-foreground">{allTimeline.length} item{allTimeline.length === 1 ? "" : "s"}</span>
          </div>

          {allTimeline.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <Calendar className="mx-auto h-7 w-7 text-muted-foreground" />
              <div className="text-xs font-bold text-foreground">Nothing planned</div>
              <div className="text-[11px] text-muted-foreground">No events, tasks, or notes on this day.</div>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {allTimeline.map((item) => {
                if (item.kind === "event") {
                  const evt = item.data as CalendarEvent;
                  return renderEventRow(evt);
                }
                if (item.kind === "task") {
                  const task = item.data as Task;
                  return renderTaskRow(task);
                }
                const note = item.data as ProjectNote;
                return renderNoteRow(note);
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "events" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" /> Events
            </div>
            <button
              onClick={() => setIsEventOpen(true)}
              className="text-xs text-primary hover:underline font-semibold"
            >
              + Add Event
            </button>
          </div>

          {eventsLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-surface-muted animate-pulse" />
              ))}
            </div>
          ) : eventsError ? (
            <div className="py-6 text-center space-y-3">
              <div className="text-xs text-muted-foreground">Couldn&apos;t load events.</div>
              <button
                onClick={() => refetchEvents()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          ) : dayEvents.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <Calendar className="mx-auto h-7 w-7 text-primary" />
              <div className="text-xs font-bold text-foreground">No events this day</div>
              <div className="text-[11px] text-muted-foreground">Add a call, milestone or deadline.</div>
            </div>
          ) : (
            <div className="divide-y divide-border">{dayEvents.map(renderEventRow)}</div>
          )}
        </div>
      )}

      {activeTab === "tasks" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <ListTodo className="h-4 w-4 text-primary" /> Tasks Due
            </div>
          </div>

          {tasksLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-surface-muted animate-pulse" />
              ))}
            </div>
          ) : tasksError ? (
            <div className="py-6 text-center space-y-3">
              <div className="text-xs text-muted-foreground">Couldn&apos;t load tasks.</div>
              <button
                onClick={() => refetchTasks()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          ) : dayTasks.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <ListTodo className="mx-auto h-7 w-7 text-primary" />
              <div className="text-xs font-bold text-foreground">No tasks due this day</div>
              <div className="text-[11px] text-muted-foreground">Tasks (with or without a due date) appear here.</div>
            </div>
          ) : (
            <div className="divide-y divide-border">{dayTasks.map(renderTaskRow)}</div>
          )}
        </div>
      )}

      {activeTab === "notes" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Notes
            </div>
          </div>

          {notesLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-surface-muted animate-pulse" />
              ))}
            </div>
          ) : notesError ? (
            <div className="py-6 text-center space-y-3">
              <div className="text-xs text-muted-foreground">Couldn&apos;t load notes.</div>
              <button
                onClick={() => refetchNotes()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          ) : dayNotes.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <StickyNote className="mx-auto h-7 w-7 text-amber-600 dark:text-amber-400" />
              <div className="text-xs font-bold text-foreground">No notes stored this day</div>
              <div className="text-[11px] text-muted-foreground">Notes are grouped by the day they were captured.</div>
            </div>
          ) : (
            <div className="divide-y divide-border">{dayNotes.map(renderNoteRow)}</div>
          )}
        </div>
      )}

      <EventDrawer
        isOpen={isEventOpen}
        onClose={() => setIsEventOpen(false)}
        onSaved={() => setIsEventOpen(false)}
      />

      <QuickAddSheet
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        initialKind={quickAddKind}
      />

      <ConfirmDialog
        isOpen={deletingEvent !== null}
        title="Delete Calendar Event?"
        description={
          deletingEvent ? (
            <div>
              <p className="font-bold text-foreground">{deletingEvent.title}</p>
            </div>
          ) : ""
        }
        confirmLabel="Delete Event"
        variant="destructive"
        onConfirm={handleConfirmDeleteEvent}
        onClose={() => setDeletingEvent(null)}
      />
    </div>
  );
}
