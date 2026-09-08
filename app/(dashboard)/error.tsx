"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      <div className="glass-card rounded-2xl p-10 border border-border text-center space-y-3">
        <div className="flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <AlertTriangle className="h-6 w-6" />
          </div>
        </div>
        <h2 className="text-sm font-bold text-foreground">Couldn&apos;t load this section</h2>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          {error.message || "An unexpected error occurred. Your data is safe."}
        </p>
        <button
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Try again
        </button>
      </div>
    </div>
  );
}
