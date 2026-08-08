"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { X, FileText, Save } from "lucide-react";

interface NoteEditorModalProps {
  isOpen: boolean;
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function NoteEditorModal({ isOpen, projectId, onClose, onSaved }: NoteEditorModalProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);
    MockStore.addNote({
      project_id: projectId,
      author_id: "usr_1",
      author_name: "Alex Founder",
      title: title.trim(),
      content: content.trim(),
    });

    setTitle("");
    setContent("");
    setIsSaving(false);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-card w-full max-w-lg rounded-3xl border border-white/15 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-purple-400" /> New Project Note
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Architecture decisions"
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none"
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400">Content (Markdown supported)</label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write note notes..."
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-purple-600 py-3 text-xs font-bold text-white shadow-lg shadow-purple-500/30 hover:bg-purple-500 transition-all"
          >
            <Save className="h-4 w-4" /> Save Note
          </button>
        </form>
      </div>
    </div>
  );
}
