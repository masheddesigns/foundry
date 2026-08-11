"use client";

import { useState, useEffect, useRef } from "react";
import { X, FileText, Save } from "lucide-react";
import { ProjectNote } from "@/types";
import { useCreateNote, useUpdateNote } from "@/features/shared/hooks/use-org-data";
import { formatDate } from "@/lib/utils";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface NoteEditorModalProps {
  isOpen: boolean;
  projectId: string | null;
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
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-border/80 dark:border-white/10 shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden cursor-default"
        role="dialog"
        aria-modal="true"
        aria-label={editingNote ? "Edit note" : "New note"}
      >
        <div className="w-12 h-1.5 rounded-full bg-border/60 mx-auto mt-2.5 sm:hidden shrink-0" />

        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 shrink-0 bg-surface/90 backdrop-blur-md">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-accent" /> {editingNote ? "Edit Note" : "New Project Note"}
          </h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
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
              <label className="text-xs font-semibold text-muted-foreground">Content</label>
              <textarea
                rows={6}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write note notes..."
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none font-mono resize-none"
              />
            </div>

            {updatedAt && (
              <div className="text-[10px] text-muted-foreground">
                Last updated {formatDate(updatedAt)}
              </div>
            )}
          </div>

          <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
            <button
              type="submit"
              disabled={isSaving || !title.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 text-xs font-bold text-accent-foreground shadow-lg hover:bg-indigo-600 transition-all disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {editingNote ? "Save Changes" : "Save Note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
