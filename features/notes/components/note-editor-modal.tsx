"use client";

import { useState } from "react";
import { X, FileText, Save } from "lucide-react";
import { useCreateNote } from "@/features/shared/hooks/use-org-data";

interface NoteEditorModalProps {
  isOpen: boolean;
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function NoteEditorModal({ isOpen, projectId, onClose, onSaved }: NoteEditorModalProps) {
  const createNote = useCreateNote();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);
    try {
      await createNote.mutateAsync({
        projectId,
        input: { title: title.trim(), content: content.trim() },
      });

      setTitle("");
      setContent("");
      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to create note:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-lg rounded-3xl border border-border p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-accent" /> New Project Note
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Architecture decisions"
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none"
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Content (Markdown supported)</label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write note notes..."
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3 text-xs font-bold text-accent-foreground shadow-lg hover:bg-indigo-600 transition-all"
          >
            <Save className="h-4 w-4" /> Save Note
          </button>
        </form>
      </div>
    </div>
  );
}
