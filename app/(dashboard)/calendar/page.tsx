"use client";

import { useState } from "react";
import { EventDrawer } from "@/features/calendar/components/event-drawer";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useHydrated } from "@/hooks/use-hydrated";
import { CalendarEvent, CalendarViewMode } from "@/types";
import { useCalendarEvents, useDeleteCalendarEvent, useProjects } from "@/features/shared/hooks/use-org-data";
import { Calendar, Plus, Trash2, Clock, CheckCircle2, CalendarDays, ListFilter } from "lucide-react";

export default function CalendarPage() {
  const [viewMode, setViewMode] = useState<CalendarViewMode>("agenda");
  const [isEventOpen, setIsEventOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<CalendarEvent | null>(null);
  const mounted = useHydrated();

  const { data: events = [] } = useCalendarEvents();
  const { data: projects = [] } = useProjects();
  const deleteCalendarEvent = useDeleteCalendarEvent();

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const handleConfirmDeleteEvent = async () => {
    if (!deletingEvent) return;
    try {
      await deleteCalendarEvent.mutateAsync(deletingEvent.id);
      setDeletingEvent(null);
    } catch (err) {
      console.error("Failed to delete calendar event:", err);
    }
  };

  const renderSyncBadge = (status: string) => {
    switch (status) {
      case "synced":
        return (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" /> Synced to Google
          </span>
        );
      case "pending_sync":
        return (
          <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3 animate-spin" /> Pending Sync
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground border border-border">
            Foundry Only
          </span>
        );
    }
  };

  return (
    <div className="space-y-5 animate-fade-in pb-16" suppressHydrationWarning>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" /> Venture Calendar & Schedule
          </h2>
          <p className="text-xs text-muted-foreground">One-way sync (Foundry → Google Calendar)</p>
        </div>

        <button
          onClick={() => setIsEventOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow hover:bg-blue-600 transition-all"
        >
          <Plus className="h-4 w-4" /> Add Event
        </button>
      </div>

      {/* View Mode Toggles */}
      <div className="flex items-center gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border w-fit">
        {[
          { id: "agenda", label: "Agenda / List", icon: ListFilter },
          { id: "week", label: "Week View", icon: CalendarDays },
          { id: "month", label: "Month View", icon: Calendar },
        ].map((mode) => {
          const Icon = mode.icon;
          return (
            <button
              key={mode.id}
              onClick={() => setViewMode(mode.id as CalendarViewMode)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === mode.id
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>

      {/* Agenda / List View */}
      {viewMode === "agenda" && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
            Upcoming Venture Schedule
          </div>

          {events.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No calendar events scheduled yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {events.map((evt) => {
                const project = evt.project_id ? projectMap.get(evt.project_id) : null;
                const startDate = new Date(evt.start_at);

                return (
                  <div key={evt.id} className="py-3.5 flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center justify-center rounded-xl bg-surface-muted border border-border px-3 py-2 text-center min-w-[54px]">
                        <span className="text-[10px] uppercase font-bold text-primary">
                          {startDate.toLocaleString("default", { month: "short" })}
                        </span>
                        <span className="text-base font-extrabold text-foreground">
                          {startDate.getDate()}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="text-sm font-bold text-foreground flex items-center gap-2">
                          {evt.title}
                          {renderSyncBadge(evt.sync_status)}
                        </div>

                        {evt.description && (
                          <p className="text-xs text-muted-foreground">{evt.description}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {project && (
                            <span className="flex items-center gap-1 text-foreground font-medium">
                              {project.emoji} {project.name}
                            </span>
                          )}
                          <span>•</span>
                          <span suppressHydrationWarning>
                            {mounted ? startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "10:00 AM"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => setDeletingEvent(evt)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      title="Delete event"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Week / Month Grid Visual Placeholders */}
      {(viewMode === "week" || viewMode === "month") && (
        <div className="glass-card rounded-2xl p-5 border border-border space-y-4 text-center">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
            {viewMode === "week" ? "Current Week Schedule" : "Month Matrix"}
          </div>
          <div className="grid grid-cols-7 gap-1 py-4">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="text-[11px] font-bold text-muted-foreground py-1 border-b border-border">
                {day}
              </div>
            ))}
            {Array.from({ length: 31 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-xl bg-surface-muted p-1 border border-border text-[10px] text-muted-foreground flex flex-col justify-between"
              >
                <span>{i + 1}</span>
                {i === 10 || i === 12 ? (
                  <span className="rounded bg-blue-500/20 px-1 py-0.5 text-[9px] font-semibold text-primary truncate">
                    Foundry Event
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      <EventDrawer
        isOpen={isEventOpen}
        onClose={() => setIsEventOpen(false)}
        onSaved={() => {}}
      />

      <ConfirmDialog
        isOpen={deletingEvent !== null}
        title="Delete Calendar Event?"
        description={
          deletingEvent ? (
            <div>
              <p className="font-bold text-foreground">{deletingEvent.title}</p>
              {deletingEvent.google_event_id && (
                <p className="mt-1 text-blue-600 dark:text-blue-400">
                  This event is connected to Google Calendar. Deleting will remove it from Foundry and update Google Calendar.
                </p>
              )}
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
