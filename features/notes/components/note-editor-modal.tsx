"use client";

import { useState, useEffect, useRef } from "react";
import { X, FileText, Save } from "lucide-react";
import { ProjectNote } from "@/types";
import { useCreateNote, useUpdateNote } from "@/features/shared/hooks/use-org-data";
import { formatDate } from "@/lib/utils";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface NoteEditorModalProps {
  isOpen: boolean;
  projectId: string;
  editingNote?: ProjectNote | null;
  onClose: () => void;
  onSaved: () => void;
}

export function NoteEditorModal({ isOpen, projectId, editingNote, onClose, onSaved }: NoteEditorModalProps) {
  const createNote = useCreateNote();
  const updateNote = useUpdateNote();
  const panelRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(editingNote?.title ?? "");
  const [content, setContent] = useState(editingNote?.content ?? "");
  const [isSaving, setIsSaving] = useState(false);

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
    if (!title.trim()) return;

    setIsSaving(true);
    try {
      if (editingNote) {
        await updateNote.mutateAsync({
          noteId: editingNote.id,
          input: { title: title.trim(), content: content.trim() },
        });
      } else {
        await createNote.mutateAsync({
          projectId,
          input: { title: title.trim(), content: content.trim() },
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      console.error("Failed to save note:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const updatedAt = editingNote?.updated_at;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in" suppressHydrationWarning>
      <div ref={panelRef} className="glass-card w-full max-w-lg rounded-3xl border border-border p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label={editingNote ? "Edit note" : "New note"}>
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-accent" /> {editingNote ? "Edit Note" : "New Project Note"}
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
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write note notes..."
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none font-mono"
            />
          </div>

          {updatedAt && (
            <div className="text-[10px] text-muted-foreground">
              Last updated {formatDate(updatedAt)}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3 text-xs font-bold text-accent-foreground shadow-lg hover:bg-indigo-600 transition-all"
          >
            <Save className="h-4 w-4" /> {editingNote ? "Save Changes" : "Save Note"}
          </button>
        </form>
      </div>
    </div>
  );
}
