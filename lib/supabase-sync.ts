/**
 * supabase-sync.ts
 * ----------------
 * Syncs org membership data to/from Supabase so it's visible across all browsers.
 * Falls back silently to localStorage-only if Supabase tables don't exist yet.
 */

import { supabase } from "./supabase-client";
import { Organization, OrganizationMember } from "@/types";

// ─── Push member join to Supabase ────────────────────────────────────────────

export async function pushMemberJoinToSupabase(
  orgId: string,
  orgName: string,
  orgCurrency: string,
  userId: string,
  userName: string,
  userEmail: string,
  userAvatar: string,
  role: string
): Promise<void> {
  try {
    // 1. Upsert the organization record
    await supabase.from("organizations").upsert(
      {
        id: orgId,
        name: orgName,
        slug: orgName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: "Joined via invitation",
        currency: orgCurrency || "INR",
        created_by: userId,
        created_at: new Date().toISOString(),
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    // 2. Upsert the member record
    await supabase.from("org_members").upsert(
      {
        id: `${orgId}_${userId}`,
        organization_id: orgId,
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        user_avatar: userAvatar,
        role: role === "owner" ? "member" : role,
        status: "active",
        joined_at: new Date().toISOString(),
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
  } catch {
    // Silently fail — localStorage is the fallback
  }
}

// ─── Push owner record to Supabase when org is created ───────────────────────

export async function pushOrgCreationToSupabase(
  org: Organization,
  userId: string,
  userName: string,
  userEmail: string,
  userAvatar: string
): Promise<void> {
  try {
    await supabase.from("organizations").upsert(
      {
        id: org.id,
        name: org.name,
        slug: org.slug,
        description: org.description || "",
        currency: org.currency || "INR",
        created_by: userId,
        created_at: org.created_at || new Date().toISOString(),
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    await supabase.from("org_members").upsert(
      {
        id: `${org.id}_${userId}`,
        organization_id: org.id,
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        user_avatar: userAvatar,
        role: "owner",
        status: "active",
        joined_at: new Date().toISOString(),
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
  } catch {
    // Silently fail
  }
}

// ─── Fetch members from Supabase and merge into localStorage ─────────────────

export async function fetchAndMergeOrgMembers(orgId: string): Promise<OrganizationMember[]> {
  try {
    const { data, error } = await supabase
      .from("org_members")
      .select("*")
      .eq("organization_id", orgId);

    if (error || !data) return [];

    // Merge remote members into local storage
    const localKey = "foundry_org_members";
    const stored = localStorage.getItem(localKey);
    const localMembers: OrganizationMember[] = stored ? JSON.parse(stored) : [];

    const merged = [...localMembers];
    for (const remote of data) {
      if (!merged.some((m) => m.user_id === remote.user_id && m.organization_id === remote.organization_id)) {
        merged.push({
          id: remote.id,
          organization_id: remote.organization_id,
          user_id: remote.user_id,
          user_name: remote.user_name,
          user_email: remote.user_email,
          user_avatar: remote.user_avatar,
          role: remote.role,
          status: remote.status,
          joined_at: remote.joined_at,
        });
      }
    }

    localStorage.setItem(localKey, JSON.stringify(merged));
    return merged;
  } catch {
    return [];
  }
}

// ─── Fetch org from Supabase by ID ───────────────────────────────────────────

export async function fetchOrgFromSupabase(orgId: string): Promise<Organization | null> {
  try {
    const { data, error } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single();

    if (error || !data) return null;
    return data as Organization;
  } catch {
    return null;
  }
}

// ─── Fetch all orgs user belongs to from Supabase ────────────────────────────

export async function fetchUserOrgsFromSupabase(userId: string): Promise<{ org: Organization; role: string }[]> {
  try {
    const { data: memberRows, error } = await supabase
      .from("org_members")
      .select("organization_id, role")
      .eq("user_id", userId)
      .eq("status", "active");

    if (error || !memberRows || memberRows.length === 0) return [];

    const orgIds = memberRows.map((r: any) => r.organization_id);
    const { data: orgs } = await supabase
      .from("organizations")
      .select("*")
      .in("id", orgIds);

    if (!orgs) return [];

    return orgs.map((org: any) => ({
      org: org as Organization,
      role: memberRows.find((r: any) => r.organization_id === org.id)?.role || "member",
    }));
  } catch {
    return [];
  }
}
