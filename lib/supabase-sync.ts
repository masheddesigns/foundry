/**
 * supabase-sync.ts
 * ----------------
 * Syncs org membership, projects, and transactions to/from Supabase so all
 * members see real-time workspace data, members list, and financial totals across browsers.
 */

import { supabase } from "./supabase-client";
import { MockStore } from "./mock-store";
import { Organization, OrganizationMember, Project, Transaction } from "@/types";

export function ensureUuid(str: string): string {
  if (!str) return "00000000-0000-4000-8000-000000000000";
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(str)) return str;

  let hash1 = 0;
  let hash2 = 0;
  for (let i = 0; i < str.length; i++) {
    hash1 = (hash1 << 5) - hash1 + str.charCodeAt(i);
    hash1 |= 0;
    hash2 = (hash2 << 7) - hash2 + str.charCodeAt(i);
    hash2 |= 0;
  }
  const h1 = Math.abs(hash1).toString(16).padStart(8, "0").substring(0, 8);
  const h2 = Math.abs(hash2).toString(16).padStart(4, "0").substring(0, 4);
  const h3 = "4" + Math.abs(hash1 * 13).toString(16).padStart(3, "0").substring(0, 3);
  const h4 = "8" + Math.abs(hash2 * 17).toString(16).padStart(3, "0").substring(0, 3);
  const h5 = Math.abs(hash1 * 31).toString(16).padStart(12, "0").substring(0, 12);
  return `${h1}-${h2}-${h3}-${h4}-${h5}`;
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
    const validOrgId = ensureUuid(orgId);
    const validUserId = ensureUuid(userId);

    if (userId && userEmail) {
      const profileRows = [
        {
          id: userId,
          name: userName || "Member",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`,
          updated_at: new Date().toISOString(),
        },
      ];
      if (validUserId !== userId) {
        profileRows.push({
          id: validUserId,
          name: userName || "Member",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`,
          updated_at: new Date().toISOString(),
        });
      }
      await supabase.from("profiles").upsert(profileRows, { onConflict: "id" });
    }

    const orgRows = [
      {
        id: orgId,
        name: orgName,
        slug: orgName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: "Joined via invitation",
        currency: orgCurrency || "INR",
        created_by: userId,
        updated_at: new Date().toISOString(),
      },
    ];
    if (validOrgId !== orgId) {
      orgRows.push({
        id: validOrgId,
        name: orgName,
        slug: (orgName + "-uuid").toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: "Joined via invitation",
        currency: orgCurrency || "INR",
        created_by: validUserId,
        updated_at: new Date().toISOString(),
      });
    }
    await supabase.from("organizations").upsert(orgRows, { onConflict: "id" });

    const memberRows = [
      {
        id: ensureUuid(`${orgId}_${userId}`),
        organization_id: orgId,
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        user_avatar: userAvatar,
        role: role || "member",
        status: "active",
        joined_at: new Date().toISOString(),
      },
    ];
    if (validOrgId !== orgId || validUserId !== userId) {
      memberRows.push({
        id: ensureUuid(`${validOrgId}_${validUserId}`),
        organization_id: validOrgId,
        user_id: validUserId,
        user_name: userName,
        user_email: userEmail,
        user_avatar: userAvatar,
        role: role || "member",
        status: "active",
        joined_at: new Date().toISOString(),
      });
    }
    const { error: memberErr } = await supabase.from("organization_members").upsert(memberRows, { onConflict: "id" });
    if (memberErr) console.error("pushMemberJoinToSupabase member error:", memberErr);
  } catch (err) {
    console.error("pushMemberJoinToSupabase error:", err);
  }
}

// ─── Push owner record to Supabase ───────────────────────────────────────────

export async function pushOrgCreationToSupabase(
  org: Organization,
  userId: string,
  userName: string,
  userEmail: string,
  userAvatar: string
): Promise<void> {
  if (!org || !org.id) return;
  try {
    const effectiveUserId = userId || org.created_by || "usr_owner";
    const validOrgId = ensureUuid(org.id);
    const validUserId = ensureUuid(effectiveUserId);

    if (effectiveUserId && userEmail) {
      const profileRows = [
        {
          id: effectiveUserId,
          name: userName || "Owner",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${effectiveUserId}`,
          updated_at: new Date().toISOString(),
        },
      ];
      if (validUserId !== effectiveUserId) {
        profileRows.push({
          id: validUserId,
          name: userName || "Owner",
          email: userEmail,
          avatar: userAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${effectiveUserId}`,
          updated_at: new Date().toISOString(),
        });
      }
      await supabase.from("profiles").upsert(profileRows, { onConflict: "id" });
    }

    const orgRows = [
      {
        id: org.id,
        name: org.name,
        slug: org.slug || org.name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: org.description || "",
        currency: org.currency || "INR",
        created_by: effectiveUserId,
        updated_at: new Date().toISOString(),
      },
    ];
    if (validOrgId !== org.id) {
      orgRows.push({
        id: validOrgId,
        name: org.name,
        slug: (org.name + "-uuid").toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: org.description || "",
        currency: org.currency || "INR",
        created_by: validUserId,
        updated_at: new Date().toISOString(),
      });
    }
    await supabase.from("organizations").upsert(orgRows, { onConflict: "id" });

    if (effectiveUserId || userId) {
      const memberRows: any[] = [];
      const userIdsToPush = Array.from(new Set([effectiveUserId, userId, validUserId])).filter(Boolean);

      for (const uid of userIdsToPush) {
        memberRows.push({
          id: ensureUuid(`${org.id}_${uid}`),
          organization_id: org.id,
          user_id: uid,
          user_name: userName || "Owner",
          user_email: userEmail || "",
          user_avatar: userAvatar,
          role: "owner",
          status: "active",
          joined_at: new Date().toISOString(),
        });
        if (validOrgId !== org.id) {
          memberRows.push({
            id: ensureUuid(`${validOrgId}_${uid}`),
            organization_id: validOrgId,
            user_id: uid,
            user_name: userName || "Owner",
            user_email: userEmail || "",
            user_avatar: userAvatar,
            role: "owner",
            status: "active",
            joined_at: new Date().toISOString(),
          });
        }
      }
      await supabase.from("organization_members").upsert(memberRows, { onConflict: "id" });
    }
  } catch (err) {
    console.error("pushOrgCreationToSupabase error:", err);
  }
}

function generateSecureToken(): string {
  const cryptoObj = typeof window !== "undefined" ? window.crypto : (globalThis as any).crypto;
  if (cryptoObj && cryptoObj.getRandomValues) {
    const bytes = new Uint8Array(24);
    cryptoObj.getRandomValues(bytes);
    return `INV_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  }
  const nodeCrypto = require("crypto");
  return `INV_${nodeCrypto.randomBytes(24).toString("hex")}`;
}

// ─── Organization Invites in Supabase ────────────────────────────────────────

export async function createInviteInSupabase(
  orgId: string,
  email: string,
  role: string,
  invitedBy: string
): Promise<string> {
  if (!orgId) return "";
  try {
    const validOrgId = ensureUuid(orgId);
    const validInvitedBy = invitedBy ? ensureUuid(invitedBy) : null;
    const token = generateSecureToken();
    const expiresAt = new Date(Date.now() + 86400000 * 7).toISOString(); // 7 days

    await supabase.from("organization_invites").insert({
      id: ensureUuid(`inv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`),
      organization_id: validOrgId,
      email: email || "invite@foundry.app",
      role: role === "owner" ? "member" : role,
      token,
      expires_at: expiresAt,
      invited_by: validInvitedBy,
      created_at: new Date().toISOString(),
    });

    return token;
  } catch (err) {
    console.error("createInviteInSupabase error:", err);
    return "";
  }
}

export async function fetchInviteFromSupabase(token: string): Promise<any | null> {
  if (!token) return null;
  try {
    const { data: rpcData, error: rpcErr } = await supabase.rpc("get_invite_by_token", { p_token: token });
    if (!rpcErr && rpcData) return rpcData;

    const { data, error } = await supabase
      .from("organization_invites")
      .select("*, organizations(name, currency)")
      .eq("token", token)
      .single();

    if (error || !data) return null;

    if (data.revoked_at || new Date(data.expires_at) < new Date()) return null;
    return data;
  } catch {
    return null;
  }
}

export async function acceptInviteInSupabase(token: string): Promise<{ success: boolean; error?: string }> {
  if (!token) return { success: false, error: "No token provided" };
  try {
    const { data, error } = await supabase.rpc("accept_organization_invite", { invite_token: token });
    if (error) {
      console.error("accept_organization_invite RPC error:", error);
      return { success: false, error: error.message };
    }
    return data || { success: true };
  } catch (err: any) {
    console.error("acceptInviteInSupabase error:", err);
    return { success: false, error: err.message || "Failed to accept invite" };
  }
}

export async function autoAcceptPendingInvitesForEmail(email: string): Promise<boolean> {
  if (!email) return false;
  try {
    const { data: invites } = await supabase
      .from("organization_invites")
      .select("token, expires_at")
      .ilike("email", email.trim())
      .is("accepted_at", null)
      .is("revoked_at", null);

    if (!invites || invites.length === 0) return false;

    let acceptedAny = false;
    for (const inv of invites) {
      if (new Date(inv.expires_at) > new Date()) {
        const res = await acceptInviteInSupabase(inv.token);
        if (res.success) acceptedAny = true;
      }
    }
    return acceptedAny;
  } catch {
    return false;
  }
}

export async function revokeInviteInSupabase(token: string): Promise<void> {
  if (!token) return;
  try {
    await supabase
      .from("organization_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token", token);
  } catch (err) {
    console.error("revokeInviteInSupabase error:", err);
  }
}

// ─── Delete Org from Supabase (Strict RPC Enforcement) ──────────────────────

export async function deleteOrgFromSupabase(orgId: string): Promise<void> {
  if (!orgId) return;
  try {
    const validOrgId = ensureUuid(orgId);
    const { error } = await supabase.rpc("delete_organization", { target_org_id: orgId });
    if (error) {
      await supabase.rpc("delete_organization", { target_org_id: validOrgId });
    }
  } catch (err) {
    console.error("deleteOrgFromSupabase RPC error:", err);
  }
}

// ─── Update Member Role in Supabase ─────────────────────────────────────────

export async function updateMemberRoleInSupabase(orgId: string, userId: string, role: string): Promise<void> {
  if (!orgId || !userId) return;
  try {
    await supabase
      .from("organization_members")
      .update({ role })
      .eq("organization_id", orgId)
      .eq("user_id", userId);
  } catch {}
}

// ─── Delete Member from Supabase ─────────────────────────────────────────────

export async function deleteMemberFromSupabase(orgId: string, userId: string): Promise<void> {
  if (!orgId || !userId) return;
  try {
    await supabase
      .from("organization_members")
      .delete()
      .eq("organization_id", orgId)
      .eq("user_id", userId);
  } catch {}
}

// ─── Fetch & merge members from Supabase ─────────────────────────────────────

export async function fetchAndMergeOrgMembers(orgId: string): Promise<OrganizationMember[]> {
  if (!orgId) return [];
  try {
    const validOrgId = ensureUuid(orgId);
    const { data: memberRows, error } = await supabase
      .from("organization_members")
      .select("*, profiles(*)")
      .or(`organization_id.eq.${orgId},organization_id.eq.${validOrgId}`);

    if (error || !memberRows || memberRows.length === 0) {
      const { data: rawRows } = await supabase
        .from("organization_members")
        .select("*")
        .or(`organization_id.eq.${orgId},organization_id.eq.${validOrgId}`);

      if (!rawRows || rawRows.length === 0) return [];
      return mergeMembersIntoLocalStorage(orgId, rawRows);
    }

    const targetOrg = MockStore.getOrganizations().find((o: Organization) => o.id === orgId || o.id === validOrgId);
    const creatorId = targetOrg?.created_by;

    const formatted = memberRows.map((r: any) => ({
      id: r.id || `${orgId}_${r.user_id}`,
      organization_id: orgId,
      user_id: r.user_id,
      user_name: r.user_name || r.profiles?.name || "Team Member",
      user_email: r.user_email || r.profiles?.email || "",
      user_avatar: r.user_avatar || r.profiles?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${r.user_id}`,
      role: (creatorId && (r.user_id === creatorId || r.user_id === ensureUuid(creatorId))) ? "owner" : (r.role || "member"),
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
  const validOrgId = ensureUuid(orgId);

  const targetOrg = MockStore.getOrganizations().find((o: Organization) => o.id === orgId || o.id === validOrgId);

  const merged = [...localMembers];
  for (const remote of remoteMembers) {
    const remoteEmail = (remote.user_email || remote.profiles?.email || "").toLowerCase();
    const isCreator = targetOrg?.created_by === remote.user_id || (targetOrg?.created_by && ensureUuid(targetOrg.created_by) === remote.user_id);
    const existingIndex = merged.findIndex(
      (m) =>
        (m.organization_id === orgId || m.organization_id === validOrgId) &&
        (m.user_id === remote.user_id ||
          (m.user_email && remoteEmail && m.user_email.toLowerCase() === remoteEmail))
    );

    const formattedMember: OrganizationMember = {
      id: remote.id || `om_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      organization_id: orgId,
      user_id: remote.user_id,
      user_name: remote.user_name || remote.profiles?.name || "Team Member",
      user_email: remote.user_email || remote.profiles?.email || "",
      user_avatar: remote.user_avatar || remote.profiles?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${remote.user_id}`,
      role: isCreator ? "owner" : (remote.role || "member"),
      status: remote.status || "active",
      joined_at: remote.joined_at || new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      merged[existingIndex] = { ...merged[existingIndex], ...formattedMember };
    } else {
      merged.push(formattedMember);
    }
  }

  // Normalize organization_id to orgId for all members of this org
  const normalized = merged.map((m) =>
    m.organization_id === validOrgId ? { ...m, organization_id: orgId } : m
  );

  if (typeof window !== "undefined") {
    localStorage.setItem(localKey, JSON.stringify(normalized));
  }

  return normalized.filter((m) => m.organization_id === orgId || m.organization_id === validOrgId);
}

// ─── Sync Projects ──────────────────────────────────────────────────────────

export async function pushProjectToSupabase(project: Project): Promise<void> {
  try {
    const validId = ensureUuid(project.id);
    const validOrgId = ensureUuid(project.organization_id);
    await supabase.from("projects").upsert(
      {
        id: validId,
        organization_id: validOrgId,
        name: project.name,
        emoji: project.emoji || "🚀",
        color: project.color || "#3b82f6",
        is_active: project.is_active ?? true,
        is_archived: project.is_archived ?? false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  } catch {}
}

export async function deleteProjectFromSupabase(projectId: string): Promise<void> {
  if (!projectId) return;
  try {
    const validId = ensureUuid(projectId);
    await supabase.from("projects").delete().or(`id.eq.${projectId},id.eq.${validId}`);
  } catch {}
}

export async function deleteTransactionFromSupabase(txId: string): Promise<void> {
  if (!txId) return;
  try {
    const validId = ensureUuid(txId);
    await supabase.from("transactions").delete().or(`id.eq.${txId},id.eq.${validId}`);
  } catch {}
}

export async function fetchAndMergeProjects(orgId: string): Promise<Project[]> {
  if (!orgId) return [];
  try {
    const validOrgId = ensureUuid(orgId);
    const { data: remoteProjects } = await supabase
      .from("projects")
      .select("*")
      .or(`organization_id.eq.${orgId},organization_id.eq.${validOrgId}`);

    if (!remoteProjects || remoteProjects.length === 0) return [];

    const localKey = "foundry_projects";
    const stored = typeof window !== "undefined" ? localStorage.getItem(localKey) : null;
    const localProjects: Project[] = stored ? JSON.parse(stored) : [];

    const merged = [...localProjects];
    for (const remote of remoteProjects) {
      const idx = merged.findIndex((p) => p.id === remote.id);
      if (idx >= 0) {
        merged[idx] = { ...merged[idx], ...remote, organization_id: orgId };
      } else {
        merged.push({ ...(remote as Project), organization_id: orgId });
      }
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(localKey, JSON.stringify(merged));
    }
    return merged.filter((p) => p.organization_id === orgId);
  } catch {
    return [];
  }
}

// ─── Sync Transactions ──────────────────────────────────────────────────────

export async function pushTransactionToSupabase(tx: Transaction): Promise<void> {
  try {
    const validId = ensureUuid(tx.id);
    const validOrgId = ensureUuid(tx.organization_id);
    await supabase.from("transactions").upsert(
      {
        id: validId,
        organization_id: validOrgId,
        type: tx.type,
        project_id: tx.project_id ? ensureUuid(tx.project_id) : null,
        amount: tx.amount,
        currency: tx.currency || "INR",
        category: tx.category,
        description: tx.description || "",
        paid_by: tx.paid_by ? ensureUuid(tx.paid_by) : null,
        payment_method: tx.payment_method || "card",
        receipt: tx.receipt || null,
        sync_state: "synced",
        transaction_date: tx.transaction_date || new Date().toISOString(),
        created_by: tx.created_by ? ensureUuid(tx.created_by) : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  } catch {}
}

export async function fetchAndMergeTransactions(orgId: string): Promise<Transaction[]> {
  if (!orgId) return [];
  try {
    const validOrgId = ensureUuid(orgId);
    const { data: remoteTxs } = await supabase
      .from("transactions")
      .select("*")
      .or(`organization_id.eq.${orgId},organization_id.eq.${validOrgId}`);

    if (!remoteTxs || remoteTxs.length === 0) return [];

    const localKey = "foundry_transactions";
    const stored = typeof window !== "undefined" ? localStorage.getItem(localKey) : null;
    const localTxs: Transaction[] = stored ? JSON.parse(stored) : [];

    const merged = [...localTxs];
    for (const remote of remoteTxs) {
      const idx = merged.findIndex((t) => t.id === remote.id);
      if (idx >= 0) {
        merged[idx] = { ...merged[idx], ...remote, organization_id: orgId };
      } else {
        merged.push({ ...(remote as Transaction), organization_id: orgId });
      }
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(localKey, JSON.stringify(merged));
    }
    return merged.filter((t) => t.organization_id === orgId);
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
    const { data: memberRows } = await supabase
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", userId)
      .eq("status", "active");

    const memberOrgIds = memberRows ? memberRows.map((r: any) => r.organization_id) : [];

    const { data: createdOrgs } = await supabase
      .from("organizations")
      .select("*")
      .eq("created_by", userId);

    const createdOrgIds = createdOrgs ? createdOrgs.map((o: any) => o.id) : [];
    const allOrgIds = Array.from(new Set([...memberOrgIds, ...createdOrgIds]));

    if (allOrgIds.length === 0) return [];

    const { data: orgs } = await supabase
      .from("organizations")
      .select("*")
      .in("id", allOrgIds);

    if (!orgs) return [];

    return orgs.map((org: any) => {
      const memberMatch = memberRows?.find((r: any) => r.organization_id === org.id);
      const isCreator = org.created_by === userId;
      return {
        org: org as Organization,
        role: isCreator ? "owner" : (memberMatch?.role || "member"),
      };
    });
  } catch {
    return [];
  }
}
