"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X, Loader2 } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { useMounted } from "@/hooks/use-mounted";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string | React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  requireMatchText?: string;
  isLoading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  requireMatchText,
  isLoading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [matchInput, setMatchInput] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const mounted = useMounted();
  const panelRef = useRef<HTMLDivElement>(null);

  // Reset the confirmation text each time the dialog (re)opens, without a
  // setState-in-effect: state is adjusted during render instead.
  if (isOpen && !wasOpen) {
    setWasOpen(true);
    setMatchInput("");
  }
  if (!isOpen && wasOpen) {
    setWasOpen(false);
  }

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

  if (!isOpen || !mounted) return null;

  const isMatchValid = !requireMatchText || matchInput.trim().toUpperCase() === requireMatchText.trim().toUpperCase();

  const isDestructive = variant === "destructive";

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 pb-24 sm:pb-6 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-md rounded-3xl border border-border/80 dark:border-white/10 p-5 sm:p-6 shadow-2xl flex flex-col max-h-[75vh] sm:max-h-[85vh] overflow-hidden cursor-default"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between shrink-0 pb-2">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 ${
              isDestructive ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20" : "bg-primary/10 text-primary border border-primary/20"
            }`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">{title}</h3>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar pr-0.5 space-y-4 text-xs text-muted-foreground leading-relaxed">
          {description}

          {requireMatchText && (
            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Type <span className="text-foreground font-mono font-extrabold">{requireMatchText}</span> to confirm
              </label>
              <input
                type="text"
                value={matchInput}
                onChange={(e) => setMatchInput(e.target.value)}
                placeholder={`Type "${requireMatchText}"`}
                className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-rose-500 focus:outline-none font-mono"
                autoFocus
              />
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-3 shrink-0 border-t border-border/60 mt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 rounded-xl bg-surface-muted py-2.5 text-xs font-semibold text-muted-foreground border border-border hover:bg-surface transition-all"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!isMatchValid || isLoading}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all shadow-md ${
              isDestructive
                ? "bg-rose-600 dark:bg-rose-500 text-white hover:bg-rose-700 disabled:opacity-40"
                : "bg-primary text-primary-foreground hover:bg-blue-600 disabled:opacity-40"
            }`}
          >
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
