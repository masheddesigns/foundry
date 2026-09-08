import type { Organization, OrganizationInvite, OrganizationMember, OrgRole } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";
import { mapInvite, mapMember, mapOrganization } from "./mappers";
import { getCurrentUser } from "./auth";

// ─── Organizations ───────────────────────────────────────────────────────────

export interface OrgMembership {
  organization: Organization;
  role: OrgRole;
}

export async function getMyOrganizations(userId?: string): Promise<OrgMembership[]> {
  const uid = userId ?? (await getCurrentUser()).id;
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organization:organizations(*)")
    .eq("user_id", requireUuid(uid, "user id"))
    .eq("status", "active");
  if (error) throw toFoundryError(error, "Failed to load your organizations.");

  const memberships: OrgMembership[] = [];
  for (const row of data ?? []) {
    if (row.organization) {
      memberships.push({ organization: mapOrganization(row.organization), role: row.role as OrgRole });
    }
  }
  return memberships;
}

export async function getOrganization(orgId: string): Promise<Organization> {
  const { data, error } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", requireUuid(orgId, "organization id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load organization.");
  if (!data) throw new FoundryError("NOT_FOUND", "Organization not found or you are not a member.");
  return mapOrganization(data);
}

export interface CreateOrganizationInput {
  name: string;
  description?: string;
  currency?: string;
}

export async function createOrganization(input: CreateOrganizationInput): Promise<Organization> {
  const { data: orgId, error } = await supabase.rpc("create_organization_with_owner", {
    p_name: input.name.trim(),
    p_description: input.description?.trim() || null,
    p_currency: input.currency || "INR",
  });
  if (error) throw toFoundryError(error, "Failed to create organization.");
  if (!orgId) throw new FoundryError("DATABASE", "Create organization returned no id.");
  return getOrganization(orgId);
}

export interface UpdateOrganizationInput {
  name?: string;
  description?: string;
  currency?: string;
}

export async function updateOrganization(orgId: string, input: UpdateOrganizationInput): Promise<void> {
  const { error } = await supabase.rpc("update_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_name: input.name?.trim() || null,
    p_description: input.description === undefined ? null : input.description.trim(),
    p_currency: input.currency || null,
  });
  if (error) throw toFoundryError(error, "Failed to update organization.");
}

export async function deleteOrganization(orgId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to delete organization.");
}

// ─── Members ─────────────────────────────────────────────────────────────────

export async function getOrgMembers(orgId: string): Promise<OrganizationMember[]> {
  const { data, error } = await supabase
    .from("organization_members")
    .select(
      "id, organization_id, user_id, role, status, joined_at, created_at, " +
        "profile:profiles!organization_members_user_id_fkey(id, name, email, avatar, upi_id)"
    )
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .eq("status", "active")
    .order("joined_at", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load members.");
  return (data ?? []).map(mapMember);
}

export async function updateMemberRole(orgId: string, userId: string, role: OrgRole): Promise<void> {
  const { error } = await supabase.rpc("update_org_member_role", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_target_user_id: requireUuid(userId, "user id"),
    p_new_role: role,
  });
  if (error) throw toFoundryError(error, "Failed to update member role.");
}

export async function removeMember(orgId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_org_member", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_target_user_id: requireUuid(userId, "user id"),
  });
  if (error) throw toFoundryError(error, "Failed to remove member.");
}

export async function leaveOrganization(orgId: string): Promise<void> {
  const { error } = await supabase.rpc("leave_organization", {
    p_org_id: requireUuid(orgId, "organization id"),
  });
  if (error) throw toFoundryError(error, "Failed to leave organization.");
}

// ─── Invitations ─────────────────────────────────────────────────────────────

export async function createInvite(orgId: string, email: string, role: OrgRole): Promise<string> {
  if (role === "owner" || role === "admin") {
    throw new FoundryError("VALIDATION", "Invitations can only grant member or viewer roles.");
  }
  const { data: token, error } = await supabase.rpc("create_organization_invite", {
    p_org_id: requireUuid(orgId, "organization id"),
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw toFoundryError(error, "Failed to create invitation.");
  return String(token ?? "");
}

export interface PublicInviteInfo {
  id: string;
  organization_id: string;
  email: string;
  role: OrgRole;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  invited_by: string | null;
  created_at: string;
  organization_name: string;
  organization_currency: string | null;
}

export async function getInviteByToken(token: string): Promise<PublicInviteInfo | null> {
  const { data, error } = await supabase.rpc("get_invite_by_token", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to load invitation.");
  return (data as PublicInviteInfo | null) ?? null;
}

export interface AcceptInviteResult {
  success: boolean;
  organization_id?: string;
  role?: OrgRole;
  error?: string;
}

export async function acceptInvite(token: string): Promise<AcceptInviteResult> {
  const { data, error } = await supabase.rpc("accept_organization_invite", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to accept invitation.");
  const result = (data ?? {}) as AcceptInviteResult;
  if (result.success === false) {
    throw new FoundryError("VALIDATION", result.error || "Invitation could not be accepted.");
  }
  return result;
}

export async function revokeInvite(token: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_organization_invite", {
    p_token: requireUuid(token, "invite token"),
  });
  if (error) throw toFoundryError(error, "Failed to revoke invitation.");
}

export async function getOrgInvites(orgId: string): Promise<OrganizationInvite[]> {
  const { data, error } = await supabase
    .from("organization_invites")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw toFoundryError(error, "Failed to load invitations.");
  return (data ?? []).map(mapInvite);
}
