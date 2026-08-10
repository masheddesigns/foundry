"use client";

// ============================================================================
// lib/realtime.tsx — cross-account realtime sync for the active organization.
//
// One channel per active org (`org-sync-<orgId>`) carrying postgres_changes
// subscriptions for every org-scoped table the app renders. Events are routed
// to the existing React Query slices via queryClient.invalidateQueries, so a
// change made by another account in the same org refetches that org's data
// through the normal data layer — no polling, no full-page reload, no local
// data source.
//
// A second channel (`membership-<userId>`) watches ONLY the current user's own
// organization_members rows (`user_id=eq.<me>`), so role changes, invites
// accepted elsewhere, and being removed from an org reconcile the OrgContext
// membership list in realtime (removal → active org switches automatically).
//
// Security is unchanged: Supabase Realtime Authorization evaluates the RLS
// SELECT policies as the subscribing role (authenticated) before delivering
// each event, so a subscriber can only ever receive events for rows it can
// already read. Nothing here bypasses RLS, and every fallback path
// (visibility change, reconnect, network restore) refetches through
// lib/data.ts. transaction_splits is intentionally not subscribed: it has no
// organization_id column, is 1:1 derived from transactions, and is never
// mutated independently, so transaction events already cover split changes.
// ============================================================================

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase-client";
import { useOrg } from "@/components/org-context";

// Channel join state is tracked per-org so a stale org's status is never shown
// during an org switch; the socket connection state is polled so the indicator
// reflects the realtime transport, not just that the provider mounted.
export type RealtimeStatus = "connecting" | "connected" | "reconnecting" | "error" | "offline";

const RealtimeStatusContext = createContext<RealtimeStatus>("offline");

export function useRealtimeStatus(): RealtimeStatus {
  return useContext(RealtimeStatusContext);
}

const ORG_SYNC_TABLES = [
  "organizations",
  "organization_members",
  "organization_invites",
  "projects",
  "transactions",
  "project_notes",
  "tasks",
  "calendar_events",
  "account_mappings",
  "categories",
  "export_batches",
  "activity",
  "settlements",
] as const;

export function RealtimeSyncProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { currentOrg, refresh } = useOrg();
  const orgId = currentOrg?.id ?? null;

  const [userId, setUserId] = useState<string | null>(null);
  // Per-org channel join state (keyed by org so switching orgs never shows a
  // stale "connected"), plus the realtime socket transport state.
  const [channelState, setChannelState] = useState<{ org: string; status: "pending" | "connected" | "error" } | null>(null);
  const [socketState, setSocketState] = useState<string>("connecting");

  // Watch the realtime transport. `connectionState()` reflects the actual
  // WebSocket: open / connecting / closing / closed. Polled (cheap, local)
  // because realtime-js does not surface a typed transport-status listener.
  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        setSocketState(supabase.realtime.connectionState());
      } catch {
        setSocketState("closed");
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, []);

  // Resolve the signed-in user id and react to sign-in/sign-out so channels
  // are torn down when the session goes away.
  useEffect(() => {
    let cancelled = false;

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUserId(data.session?.user.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setUserId(session?.user.id ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  // Invalidates every org-scoped slice. Used as the full reconciliation pass
  // whenever the channel (re)subscribes or the network is restored.
  const invalidateOrgSlices = useCallback(
    (org: string) => {
      queryClient.invalidateQueries({ queryKey: ["transactions", org] });
      queryClient.invalidateQueries({ queryKey: ["projects", org] });
      queryClient.invalidateQueries({ queryKey: ["notes", org] });
      queryClient.invalidateQueries({ queryKey: ["tasks", org] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events", org] });
      queryClient.invalidateQueries({ queryKey: ["mappings", org] });
      queryClient.invalidateQueries({ queryKey: ["categories", org] });
      queryClient.invalidateQueries({ queryKey: ["export-batches", org] });
      queryClient.invalidateQueries({ queryKey: ["activity", org] });
      queryClient.invalidateQueries({ queryKey: ["settlements", org] });
      queryClient.invalidateQueries({ queryKey: ["invites", org] });
      queryClient.invalidateQueries({ queryKey: ["members", org] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data", org] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
    },
    [queryClient]
  );

  // Per-table event → query slices. Invalidating ["transactions", orgId] also
  // matches ["transactions", orgId, ...] variants via React Query prefix matching.
  const invalidateForEvent = useCallback(
    (org: string, table: string) => {
      const invalidate = (key: string[]) => queryClient.invalidateQueries({ queryKey: key });
      switch (table) {
        case "transactions":
          invalidate(["transactions", org]);
          invalidate(["dashboard-data", org]);
          break;
        case "projects":
          invalidate(["projects", org]);
          invalidate(["dashboard-data", org]);
          break;
        case "project_notes":
          invalidate(["notes", org]);
          break;
        case "tasks":
          invalidate(["tasks", org]);
          invalidate(["dashboard-data", org]);
          break;
        case "calendar_events":
          invalidate(["calendar-events", org]);
          invalidate(["dashboard-data", org]);
          break;
        case "account_mappings":
          invalidate(["mappings", org]);
          break;
        case "categories":
          invalidate(["categories", org]);
          break;
        case "export_batches":
          invalidate(["export-batches", org]);
          break;
        case "activity":
          invalidate(["activity", org]);
          break;
        case "settlements":
          invalidate(["settlements", org]);
          invalidate(["dashboard-data", org]);
          break;
        case "organization_invites":
          invalidate(["invites", org]);
          break;
        case "organization_members":
          invalidate(["members", org]);
          invalidate(["dashboard-data", org]);
          invalidate(["organizations"]);
          break;
        case "organizations":
          invalidate(["organizations"]);
          break;
      }
    },
    [queryClient]
  );

  // Active-org data channel + current-user membership channel. Recreated
  // whenever the org or session changes; torn down on unmount.
  useEffect(() => {
    if (!orgId || !userId) return;

    const orgChannel = supabase.channel(`org-sync-${orgId}`);
    for (const table of ORG_SYNC_TABLES) {
      orgChannel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `organization_id=eq.${orgId}` },
        (payload: RealtimePostgresChangesPayload<{ [key: string]: unknown }>) => {
          if (table === "organizations") {
            if (payload.eventType === "DELETE") {
              // Org was deleted → cascade removed our membership; reconcile.
              void refresh();
              return;
            }
            invalidateForEvent(orgId, table);
            void refresh(); // name/currency/logo changed → update OrgContext.
            return;
          }
          if (table === "organization_members") {
            invalidateForEvent(orgId, table);
            const touchesMe =
              payload.eventType === "DELETE"
                ? payload.old?.user_id === userId
                : payload.new?.user_id === userId;
            if (touchesMe) void refresh(); // role change for me → update currentRole.
            return;
          }
          invalidateForEvent(orgId, table);
        }
      );
    }
    orgChannel.subscribe((channelStatus) => {
      if (channelStatus === "SUBSCRIBED") {
        setChannelState({ org: orgId, status: "connected" });
        invalidateOrgSlices(orgId); // reconcile anything missed while unsubscribed.
      } else if (channelStatus === "CHANNEL_ERROR" || channelStatus === "TIMED_OUT") {
        setChannelState({ org: orgId, status: "error" });
      } else if (channelStatus === "CLOSED") {
        // realtime-js auto-rejoins channels, so a close is a reconnecting state.
        setChannelState({ org: orgId, status: "pending" });
      }
    });

    const membershipChannel = supabase.channel(`membership-${userId}`);
    membershipChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "organization_members", filter: `user_id=eq.${userId}` },
      () => {
        // Any change to my own memberships (removed, role changed, accepted an
        // invite elsewhere) → reconcile OrgContext, which switches active org
        // or lands on /onboarding when the last membership is gone.
        void refresh();
      }
    );
    membershipChannel.subscribe((channelStatus) => {
      if (channelStatus === "CHANNEL_ERROR" || channelStatus === "TIMED_OUT") {
        setChannelState({ org: orgId, status: "error" });
      }
    });

    return () => {
      orgChannel.unsubscribe();
      membershipChannel.unsubscribe();
    };
  }, [orgId, userId, queryClient, refresh, invalidateForEvent, invalidateOrgSlices]);

  // Fallback reconciliation: realtime is the primary path, but when the tab
  // regains focus or the network returns we refetch through the data layer so
  // nothing is missed if events were dropped while away/offline.
  useEffect(() => {
    if (!orgId) return;

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => {
      invalidateOrgSlices(orgId);
      void refresh();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [orgId, refresh, invalidateOrgSlices]);

  // Derive the displayed status so it can only ever reflect reality:
  // no session/org → offline; channel errored → error; socket down while
  // previously joined → reconnecting; joined + socket open → connected;
  // still joining → connecting.
  const joinedStatus = channelState?.org === orgId ? channelState.status : "pending";
  let displayStatus: RealtimeStatus;
  if (!orgId || !userId) {
    displayStatus = "offline";
  } else if (joinedStatus === "error") {
    displayStatus = "error";
  } else if (socketState === "open" && joinedStatus === "connected") {
    displayStatus = "connected";
  } else if (socketState !== "open") {
    displayStatus = "reconnecting";
  } else if (joinedStatus === "pending") {
    displayStatus = "connecting";
  } else {
    displayStatus = "reconnecting";
  }

  return <RealtimeStatusContext.Provider value={displayStatus}>{children}</RealtimeStatusContext.Provider>;
}
