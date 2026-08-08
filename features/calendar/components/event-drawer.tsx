"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { Project, Task, Profile } from "@/types";
import { X, Calendar, Clock, MapPin, CheckCircle2 } from "lucide-react";

interface EventDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function EventDrawer({ isOpen, onClose, onSaved }: EventDrawerProps) {
  const projects: Project[] = MockStore.getProjects();
  const tasks: Task[] = MockStore.getTasks();
  const profiles: Profile[] = MockStore.getProfiles();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id || "");
  const [taskId, setTaskId] = useState<string>("");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState<string>("10:00");
  const [endTime, setEndTime] = useState<string>("11:00");
  const [location, setLocation] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);

    const startISO = new Date(`${date}T${startTime}:00`).toISOString();
    const endISO = new Date(`${date}T${endTime}:00`).toISOString();

    MockStore.addCalendarEvent({
      project_id: projectId || null,
      task_id: taskId || null,
      created_by: "usr_1",
      title: title.trim(),
      description: description || null,
      start_at: startISO,
      end_at: endISO,
      timezone: "UTC",
      location: location || null,
      sync_status: "synced",
    });

    setTitle("");
    setDescription("");
    setLocation("");
    setIsSaving(false);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in">
      <div className="glass-card w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-white/15 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-400" /> Create Calendar Event
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Event Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Founder Strategy Sync"
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-400">Associated Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="">None (General Org)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400">Associated Task (Optional)</label>
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-400">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400">Location / Meet Link</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Google Meet or Office"
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400">Notes / Agenda</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief agenda notes..."
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-500/30 hover:bg-blue-500 transition-all"
          >
            Create Event & Sync (Foundry → Google)
          </button>
        </form>
      </div>
    </div>
  );
}
