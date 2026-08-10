"use client";

import { useMemo } from "react";
import { Calendar, CheckCircle2, Loader2, AlertTriangle, XCircle } from "lucide-react";
import { useCalendarIntegration } from "@/features/shared/hooks/use-org-data";

type IntegrationState = "checking" | "not_connected" | "connected" | "expired" | "error";

function isExpired(expiresAt: string | null | undefined): boolean {
  return expiresAt != null && new Date(expiresAt).getTime() <= Date.now();
}

export function CalendarIntegrationStatus() {
  const { data: integration, isLoading, isError, refetch } = useCalendarIntegration();

  const state: IntegrationState = useMemo(() => {
    if (isLoading) return "checking";
    if (isError) return "error";
    if (!integration || !integration.is_connected) return "not_connected";
    return "connected";
  }, [integration, isLoading, isError]);

  const expired = isExpired(integration?.expires_at);
  const resolvedState: IntegrationState = expired ? "expired" : state;

  const config: Record<IntegrationState, { badge: string; badgeClass: string; title: string; detail: string }> = {
    checking: {
      badge: "Checking…",
      badgeClass: "bg-surface-muted text-muted-foreground border border-border",
      title: "Checking calendar connection…",
      detail: "Confirming the status of your Google Calendar integration.",
    },
    not_connected: {
      badge: "Not connected",
      badgeClass: "bg-muted text-muted-foreground border border-border",
      title: "Google Calendar is not connected",
      detail: "No Google Calendar authorization is linked to your Foundry account. Automatic sync to Google Calendar is not enabled on this workspace yet.",
    },
    connected: {
      badge: "Connected",
      badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
      title: "Google Calendar is connected",
      detail: "Your account is authorized for Google Calendar sync. Events remain stored in Foundry; sync delivery is handled by the workspace integration.",
    },
    expired: {
      badge: "Token expired",
      badgeClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
      title: "Google Calendar authorization has expired",
      detail: "The stored access token is stale. Re-authorize your Google Calendar connection before relying on sync.",
    },
    error: {
      badge: "Sync error",
      badgeClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
      title: "Could not verify the calendar connection",
      detail: "Foundry couldn't read your integration status. Your connection may still be intact.",
    },
  };

  const c = config[resolvedState];

  return (
    <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-primary border border-blue-500/20 shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
              Google Calendar Integration
            </h3>
            <p className="text-xs text-muted-foreground">One-way sync (Foundry events → Google Calendar)</p>
          </div>
        </div>

        <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${c.badgeClass}`}>
          {resolvedState === "checking" ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : resolvedState === "connected" ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : resolvedState === "expired" || resolvedState === "error" ? (
            <XCircle className="h-3 w-3" />
          ) : (
            <AlertTriangle className="h-3 w-3" />
          )}
          {c.badge}
        </span>
      </div>

      <div className="rounded-xl bg-surface-muted p-3 border border-border space-y-1">
        <div className="text-xs font-bold text-foreground">{c.title}</div>
        <div className="text-[11px] text-muted-foreground leading-relaxed">{c.detail}</div>
      </div>

      {resolvedState === "error" && (
        <button
          onClick={() => refetch()}
          className="rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
        >
          Retry
        </button>
      )}

      <p className="text-[11px] text-muted-foreground">
        Foundry events are always stored in Foundry first. Google Calendar delivery requires the workspace owner to enable the integration.
      </p>
    </div>
  );
}
