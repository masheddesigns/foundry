/**
 * supabase-sync.ts
 * ----------------
 * Syncs org membership and workspace data to/from Supabase so it's visible across all browsers.
 * Uses correct table name 'organization_members' and joins with 'profiles'.
 */

import { supabase } from "./supabase-client";
import { Organization, OrganizationMember, Project, Transaction } from "@/types";

// Helper to sanitize UUID if needed or return string
function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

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
    // 1. Upsert user profile first so foreign keys don't fail
    if (userId && userEmail) {
      await supabase.from("profiles").upsert(
        {
          id: userId,
          name: userName || "Member",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
    }

    // 2. Upsert the organization record
    await supabase.from("organizations").upsert(
      {
        id: orgId,
        name: orgName,
        slug: orgName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: "Joined via invitation",
        currency: orgCurrency || "INR",
        created_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    // 3. Upsert the member record into 'organization_members'
    await supabase.from("organization_members").upsert(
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
      { onConflict: "organization_id,user_id" }
    );
  } catch {
    // Silently continue — localStorage fallback handles local state
  }
}

// ─── Push owner record to Supabase when org is created or viewed ──────────────

export async function pushOrgCreationToSupabase(
  org: Organization,
  userId: string,
  userName: string,
  userEmail: string,
  userAvatar: string
): Promise<void> {
  try {
    if (userId && userEmail) {
      await supabase.from("profiles").upsert(
        {
          id: userId,
          name: userName || "Owner",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
    }

    await supabase.from("organizations").upsert(
      {
        id: org.id,
        name: org.name,
        slug: org.slug || org.name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: org.description || "",
        currency: org.currency || "INR",
        created_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    await supabase.from("organization_members").upsert(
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
      { onConflict: "organization_id,user_id" }
    );
  } catch {
    // Silently continue
  }
}

// ─── Fetch members from Supabase and merge into localStorage ─────────────────

export async function fetchAndMergeOrgMembers(orgId: string): Promise<OrganizationMember[]> {
  if (!orgId) return [];
  try {
    // Query 'organization_members' with optional join on 'profiles'
    const { data: memberRows, error } = await supabase
      .from("organization_members")
      .select("*, profiles(*)")
      .eq("organization_id", orgId);

    if (error || !memberRows || memberRows.length === 0) {
      // Fallback query without profile join
      const { data: rawRows } = await supabase
        .from("organization_members")
        .select("*")
        .eq("organization_id", orgId);

      if (!rawRows || rawRows.length === 0) return [];
      return mergeMembersIntoLocalStorage(orgId, rawRows);
    }

    const formatted = memberRows.map((r: any) => ({
      id: r.id || `${orgId}_${r.user_id}`,
      organization_id: r.organization_id || orgId,
      user_id: r.user_id,
      user_name: r.user_name || r.profiles?.name || "Team Member",
      user_email: r.user_email || r.profiles?.email || "",
      user_avatar: r.user_avatar || r.profiles?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${r.user_id}`,
      role: r.role || "member",
      status: r.status || "active",
      joined_at: r.joined_at || new Date().toISOString(),
    }));

    return mergeMembersIntoLocalStorage(orgId, formatted);
  } catch {
    return [];
  }
}

function mergeMembersIntoLocalStorage(orgId: string, remoteMembers: any[]): OrganizationMember[] {
  const localKey = "foundry_org_members";
  const stored = typeof window !== "undefined" ? localStorage.getItem(localKey) : null;
  const localMembers: OrganizationMember[] = stored ? JSON.parse(stored) : [];

  const merged = [...localMembers];
  for (const remote of remoteMembers) {
    const existingIndex = merged.findIndex(
      (m) => m.organization_id === orgId && m.user_id === remote.user_id
    );

    const formattedMember: OrganizationMember = {
      id: remote.id || `om_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      organization_id: orgId,
      user_id: remote.user_id,
      user_name: remote.user_name || remote.profiles?.name || "Team Member",
      user_email: remote.user_email || remote.profiles?.email || "",
      user_avatar: remote.user_avatar || remote.profiles?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${remote.user_id}`,
      role: remote.role || "member",
      status: remote.status || "active",
      joined_at: remote.joined_at || new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      merged[existingIndex] = { ...merged[existingIndex], ...formattedMember };
    } else {
      merged.push(formattedMember);
    }
  }

  if (typeof window !== "undefined") {
    localStorage.setItem(localKey, JSON.stringify(merged));
  }

  return merged.filter((m) => m.organization_id === orgId);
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
      .from("organization_members")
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
