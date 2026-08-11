"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Home, Layers, CalendarDays, BarChart3, Settings, Plus, X } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface CommandMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenQuickAdd: () => void;
}

export function CommandMenu({ isOpen, onClose, onOpenQuickAdd }: CommandMenuProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const [wasOpen, setWasOpen] = useState(false);

  // Reset the search query each time the menu (re)opens (render-time seed).
  if (isOpen && !wasOpen) {
    setWasOpen(true);
    setQuery("");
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useFocusTrap(isOpen, panelRef);

  if (!isOpen) return null;

  const actions = [
    {
      id: "quick_add",
      label: "Log Expense / Transaction",
      icon: Plus,
      category: "Actions",
      perform: () => {
        onClose();
        onOpenQuickAdd();
      },
    },
    {
      id: "nav_home",
      label: "Go to Dashboard",
      icon: Home,
      category: "Navigation",
      perform: () => {
        onClose();
        router.push("/");
      },
    },
    {
      id: "nav_projects",
      label: "Go to Projects",
      icon: Layers,
      category: "Navigation",
      perform: () => {
        onClose();
        router.push("/projects");
      },
    },
    {
      id: "nav_calendar",
      label: "Go to Planning",
      icon: CalendarDays,
      category: "Navigation",
      perform: () => {
        onClose();
        router.push("/planning");
      },
    },
    {
      id: "nav_reports",
      label: "Go to Reports & Exports",
      icon: BarChart3,
      category: "Navigation",
      perform: () => {
        onClose();
        router.push("/reports");
      },
    },
    {
      id: "nav_settings",
      label: "Go to Settings & Profile",
      icon: Settings,
      category: "Navigation",
      perform: () => {
        onClose();
        router.push("/settings");
      },
    },
  ];

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/75 backdrop-blur-md p-4 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-lg rounded-2xl border border-border/80 dark:border-white/10 shadow-2xl overflow-hidden cursor-default"
        role="dialog"
        aria-modal="true"
        aria-label="Command menu"
      >
        {/* Search Input */}
        <div className="flex items-center px-4 py-3 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0 mr-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search..."
            className="w-full bg-transparent text-sm text-foreground placeholder-muted-foreground focus:outline-none"
            autoFocus
          />
          <button type="button" onClick={onClose} className="rounded p-1.5 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Command Options List */}
        <div className="p-2 space-y-1 max-h-72 overflow-y-auto custom-scrollbar">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No matching commands found.
            </div>
          ) : (
            filtered.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  onClick={action.perform}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs text-foreground hover:bg-surface-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-primary" />
                    <span className="font-semibold">{action.label}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                    {action.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
