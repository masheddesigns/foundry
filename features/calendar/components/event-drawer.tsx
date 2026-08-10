"use client";

import { useState, useEffect, useRef } from "react";
import { Project, Task } from "@/types";
import { X, Calendar } from "lucide-react";
import { useProjects, useTasks, useCreateCalendarEvent, useCurrentUser } from "@/features/shared/hooks/use-org-data";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface EventDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function toLocalDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalTimeInput(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function EventDrawer({ isOpen, onClose, onSaved }: EventDrawerProps) {
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const { data: current } = useCurrentUser();
  const createCalendarEvent = useCreateCalendarEvent();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id || "");
  const [taskId, setTaskId] = useState<string>("");
  const [date, setDate] = useState<string>(() => toLocalDateInput(new Date()));
  const [startTime, setStartTime] = useState<string>(() => toLocalTimeInput(new Date()));
  const [endTime, setEndTime] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 60);
    return toLocalTimeInput(d);
  });
  const [location, setLocation] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !current?.profile) return;

    setIsSaving(true);

    const startISO = new Date(`${date}T${startTime}:00`).toISOString();
    const endISO = new Date(`${date}T${endTime}:00`).toISOString();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

    try {
      await createCalendarEvent.mutateAsync({
        project_id: projectId || null,
        task_id: taskId || null,
        title: title.trim(),
        description: description || null,
        start_at: startISO,
        end_at: endISO,
        timezone: tz,
        location: location || null,
      });

      setTitle("");
      setDescription("");
      setLocation("");
      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to create calendar event:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in" suppressHydrationWarning>
      <div ref={panelRef} className="glass-card w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-border p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Create calendar event">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" /> Create Calendar Event
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Event Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Founder Strategy Sync"
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Associated Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">None (General Org)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Associated Task (Optional)</label>
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Location / Meet Link</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Google Meet or Office"
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Notes / Agenda</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief agenda notes..."
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all"
          >
            {isSaving ? "Creating..." : "Create Event"}
          </button>
        </form>
      </div>
    </div>
  );
}
