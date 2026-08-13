"use client";

// ============================================================================
// OrgContext — the single source of truth for "which organization am I in?"
//
// One org context derived from: session user → memberships → orgs.
// The active org id is a localStorage candidate that is ALWAYS validated
// against the user's real memberships before it is used; an invalid or missing
// candidate falls back to the first membership. localStorage is only used for
// this UI preference — never for data.
// ============================================================================

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { getMyOrganizations, type OrgMembership } from "@/lib/data";
import type { Organization, OrgRole } from "@/types";

const ACTIVE_ORG_KEY = "foundry_active_org_id";

interface OrgContextValue {
  memberships: OrgMembership[];
  currentOrg: Organization | null;
  currentRole: OrgRole | null;
  isLoading: boolean;
  setActiveOrg: (orgId: string) => void;
  refresh: (selectOrgId?: string) => Promise<void>;
}

const OrgContext = createContext<OrgContextValue | null>(null);

function readStoredActiveOrg(memberships: OrgMembership[]): string | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(ACTIVE_ORG_KEY);
  if (stored && memberships.some((m) => m.organization.id === stored)) return stored;
  return memberships[0]?.organization.id ?? null;
}

export function OrgProvider({ memberships, children }: { memberships: OrgMembership[]; children: React.ReactNode }) {
  const [orgs, setOrgs] = useState<OrgMembership[]>(memberships);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(() => readStoredActiveOrg(memberships));
  const [isLoading, setIsLoading] = useState(false);
  const [syncedKey, setSyncedKey] = useState<string | null>(null);

  const membershipsKey = memberships.map((m) => m.organization.id).join("|");

  // Sync state when the memberships prop arrives/changes. Done during render
  // (the React-documented pattern) instead of an effect, so no setState runs
  // synchronously inside an effect body. Guarded by a content key so new array
  // references with the same org ids do not cause repeated updates.
  if (syncedKey !== membershipsKey) {
    setSyncedKey(membershipsKey);
    setOrgs(memberships);
    setActiveOrgId((prev) => {
      const valid =
        prev && memberships.some((m) => m.organization.id === prev)
          ? prev
          : memberships[0]?.organization.id ?? null;
      return valid;
    });
  }

  const setActiveOrg = useCallback(
    (orgId: string) => {
      if (!orgs.some((m) => m.organization.id === orgId)) return;
      setActiveOrgId(orgId);
      if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_ORG_KEY, orgId);
    },
    [orgs]
  );

  const refresh = useCallback(async (selectOrgId?: string) => {
    setIsLoading(true);
    try {
      const fresh = await getMyOrganizations();
      setSyncedKey(fresh.map((m) => m.organization.id).join("|"));
      setOrgs(fresh);
      setActiveOrgId((prev) => {
        const valid = selectOrgId && fresh.some((m) => m.organization.id === selectOrgId)
          ? selectOrgId
          : fresh.some((m) => m.organization.id === prev)
            ? prev
            : fresh[0]?.organization.id ?? null;
        if (typeof window !== "undefined") {
          if (valid) window.localStorage.setItem(ACTIVE_ORG_KEY, valid);
          else window.localStorage.removeItem(ACTIVE_ORG_KEY);
        }
        return valid;
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const current = activeOrgId ? orgs.find((m) => m.organization.id === activeOrgId) ?? null : null;

  const value = useMemo<OrgContextValue>(
    () => ({
      memberships: orgs,
      currentOrg: current?.organization ?? null,
      currentRole: current?.role ?? null,
      isLoading,
      setActiveOrg,
      refresh,
    }),
    [orgs, current, isLoading, setActiveOrg, refresh]
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error("useOrg must be used within an OrgProvider.");
  return ctx;
}
