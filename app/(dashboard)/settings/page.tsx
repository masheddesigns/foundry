"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme, ThemeMode } from "@/components/theme-provider";
import { OrganizationMember, OrgRole, Profile, OrganizationInvite } from "@/types";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CategoriesManager } from "@/features/shared/components/categories-manager";
import { CalendarIntegrationStatus } from "@/features/shared/components/calendar-integration-status";
import { BrandLogo } from "@/components/brand-logo";
import {
  Settings, ShieldCheck, Mail, UserPlus, Download, Link2, ArrowLeft, Sun, Moon, Laptop,
  FileSpreadsheet, Plus, Check, Trash2, LogOut, User, Building, ShieldAlert, Tag,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/components/org-context";
import { signOutUser } from "@/lib/supabase-client";
import * as data from "@/lib/data";
import {
  useCurrentUser,
  useOrgMembers,
  useRemoveMember,
  useUpdateMemberRole,
  useAccountMappings,
  useUpsertAccountMapping,
  useInvites,
  useCreateInvite,
  useRevokeInvite,
} from "@/features/shared/hooks/use-org-data";

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const { currentOrg, currentRole, refresh } = useOrg();

  const [activeTab, setActiveTab] = useState<"account" | "organization" | "preferences" | "categories" | "integrations" | "danger">("account");

  const { data: current } = useCurrentUser();
  const profile: Profile | null = current?.profile ?? null;
  const sessionUser = current?.user ?? null;
  const providers: string[] = (sessionUser?.app_metadata?.providers as string[] | undefined) ?? [];

  const [editingName, setEditingName] = useState<string>("");
  const [editingUpi, setEditingUpi] = useState<string>("");
  const [profileSaved, setProfileSaved] = useState(false);

  const [orgCurrency, setOrgCurrency] = useState<string>("INR");

  const [nameSeedKey, setNameSeedKey] = useState<string | undefined>(undefined);
  if (profile?.name && profile.name !== nameSeedKey) {
    setNameSeedKey(profile.name);
    setEditingName(profile.name);
  }

  const [upiSeedKey, setUpiSeedKey] = useState<string | undefined>(undefined);
  if (profile && (profile.upi_id ?? "") !== (upiSeedKey ?? "")) {
    setUpiSeedKey(profile.upi_id);
    setEditingUpi(profile.upi_id ?? "");
  }

  const [currencySeedKey, setCurrencySeedKey] = useState<string | undefined>(undefined);
  if (currentOrg?.currency && currentOrg.currency !== currencySeedKey) {
    setCurrencySeedKey(currentOrg.currency);
    setOrgCurrency(currentOrg.currency);
  }

  const { data: members = [] } = useOrgMembers();
  const { data: mappings = [] } = useAccountMappings();
  const { data: pendingInvites = [] } = useInvites();
  const removeMember = useRemoveMember();
  const updateMemberRole = useUpdateMemberRole();
  const upsertAccountMapping = useUpsertAccountMapping();
  const createInvite = useCreateInvite();
  const revokeInvite = useRevokeInvite();

  const [newCat, setNewCat] = useState("Marketing & Ads");
  const [newZohoAcc, setNewZohoAcc] = useState("Advertising Expense");
  const [mappingSaved, setMappingSaved] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("member");
  const [copiedInviteToken, setCopiedInviteToken] = useState<string | null>(null);

  const [orgCurrencySaved, setOrgCurrencySaved] = useState<boolean>(false);

  // Modal states
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [deletingMember, setDeletingMember] = useState<OrganizationMember | null>(null);
  const [isLeaveOrgOpen, setIsLeaveOrgOpen] = useState(false);
  const [isDeleteOrgOpen, setIsDeleteOrgOpen] = useState(false);

  const currentUserRole: OrgRole = currentRole || "member";
  const currentOrgId = currentOrg?.id;

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOrgId) return;

    const targetEmail = inviteEmail.trim().toLowerCase();
    const role = inviteRole === "owner" ? "member" : inviteRole;

    try {
      await createInvite.mutateAsync({ email: targetEmail, role });
      setInviteEmail("");
    } catch (err) {
      console.error("Failed to create invitation:", err);
    }
  };

  const handleCopyInviteToken = async (token: string, recipientEmail: string = "") => {
    let inviteUrl = `${window.location.origin}/join?token=${encodeURIComponent(token)}`;
    if (recipientEmail) {
      inviteUrl += `&email=${encodeURIComponent(recipientEmail)}`;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInviteToken(token);
      setTimeout(() => setCopiedInviteToken(null), 2500);
    } catch {
      // Clipboard unavailable (e.g. non-secure context) — no-op rather than a false "Copied!".
    }
  };

  const handleRevokeInvite = async (invite: OrganizationInvite) => {
    try {
      await revokeInvite.mutateAsync(invite.token);
    } catch (err) {
      console.error("Failed to revoke invitation:", err);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editingName.trim()) return;
    try {
      await data.updateProfileName(profile.id, editingName.trim());
      const upi = editingUpi.trim();
      if (upi) {
        await data.updateProfileUpi(profile.id, upi);
      }
      queryClient.invalidateQueries({ queryKey: ["current-user"] });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } catch (err) {
      console.error("Failed to update profile:", err);
    }
  };

  const handleSaveCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOrgId || !orgCurrency) return;
    try {
      await data.updateOrganization(currentOrgId, { currency: orgCurrency });
      setOrgCurrencySaved(true);
      await refresh();
      setTimeout(() => setOrgCurrencySaved(false), 3000);
    } catch (err) {
      console.error("Failed to update workspace currency:", err);
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.trim() || !newZohoAcc.trim()) return;
    try {
      await upsertAccountMapping.mutateAsync({ category: newCat.trim(), zoho_account: newZohoAcc.trim() });
      setNewZohoAcc("");
      setMappingSaved(true);
      setTimeout(() => setMappingSaved(false), 3000);
    } catch (err) {
      console.error("Failed to save mapping:", err);
    }
  };

  const handleRoleChange = async (member: OrganizationMember, role: OrgRole) => {
    try {
      await updateMemberRole.mutateAsync({ userId: member.user_id, role });
    } catch (err) {
      console.error("Failed to update member role:", err);
    }
  };

  const handleConfirmLogout = async () => {
    setIsLogoutOpen(false);
    await signOutUser();
    window.location.href = "/login";
  };

  const handleConfirmRemoveMember = async () => {
    if (!deletingMember) return;
    try {
      await removeMember.mutateAsync(deletingMember.user_id);
      setDeletingMember(null);
    } catch (err) {
      console.error("Failed to remove member:", err);
    }
  };

  const handleConfirmLeaveOrg = async () => {
    if (!currentOrgId) return;
    try {
      await data.leaveOrganization(currentOrgId);
    } catch (err) {
      console.error("Failed to leave organization:", err);
    }
    setIsLeaveOrgOpen(false);
    await refresh();
    const remaining = await data.getMyOrganizations(current?.profile?.id ?? "");
    if (remaining.length === 0) {
      await signOutUser();
      window.location.href = "/login";
    } else {
      router.push("/");
    }
  };

  const handleConfirmDeleteOrg = async () => {
    if (!currentOrgId) return;
    try {
      await data.deleteOrganization(currentOrgId);
    } catch (err) {
      console.error("Failed to delete organization:", err);
    }
    setIsDeleteOrgOpen(false);
    await refresh();
    const remaining = await data.getMyOrganizations(current?.profile?.id ?? "");
    if (remaining.length === 0) {
      await signOutUser();
      window.location.href = "/login";
    } else {
      router.push("/");
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16 overflow-x-hidden min-w-0">
      {/* Header with Back Link */}
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-medium">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>

        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" /> Founder Profile & Workspace Settings
            </h2>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>
              Manage your identity, theme, Zoho account mappings & {currentOrg ? currentOrg.name : "Organization"} team
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x">
        {[
          { id: "account", label: "Account & Profile", icon: User },
          { id: "organization", label: "Organization & Team", icon: Building },
          { id: "preferences", label: "Preferences & Theme", icon: Sun },
          { id: "categories", label: "Categories", icon: Tag },
          { id: "integrations", label: "Integrations & Zoho", icon: FileSpreadsheet },
          { id: "danger", label: "Danger Zone", icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. ACCOUNT & PROFILE TAB */}
      {activeTab === "account" && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative h-14 w-14 overflow-hidden rounded-full ring-2 ring-primary/40 shrink-0">
                <Image
                  src={profile?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"}
                  alt={profile?.name || "Founder"}
                  fill
                  unoptimized
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-1.5">
                  {profile?.name || "Founder"}
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </h3>
                <p className="text-xs text-muted-foreground">{profile?.email}</p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3 pt-2">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  placeholder={profile?.name || "Your name"}
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Email (Managed by Supabase Auth)</label>
                <input
                  type="email"
                  disabled
                  value={profile?.email || ""}
                  className="mt-1 w-full rounded-xl bg-surface-muted border border-border p-2.5 text-xs text-muted-foreground cursor-not-allowed opacity-75"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">UPI ID (for receiving payments)</label>
                <input
                  type="text"
                  value={editingUpi}
                  onChange={(e) => setEditingUpi(e.target.value)}
                  placeholder="yourname@okaxis"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Used to generate Pay links for split settlements on the Transactions page.
                </p>
              </div>

              {profileSaved && (
                <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
                  <Check className="h-4 w-4" /> Profile updated successfully!
                </div>
              )}

              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
              >
                Save Profile Changes
              </button>
            </form>
          </div>

          {/* Authentication Methods Status */}
          <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Authentication Methods
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground shrink-0">Passwordless Email OTP</span>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 truncate max-w-[45%]">
                  Verified ({profile?.email || "—"})
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground">Google OAuth 2.0</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-bold border ${providers.includes("google") ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                  {providers.includes("google") ? "Connected" : "Available"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground">GitHub OAuth</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-bold border ${providers.includes("github") ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                  {providers.includes("github") ? "Connected" : "Available"}
                </span>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 border border-border flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <LogOut className="h-4 w-4 text-rose-500" /> Log Out of Foundry
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sign out of your active Supabase session on this device.
              </p>
            </div>
            <button
              onClick={() => setIsLogoutOpen(true)}
              className="rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-4 py-2.5 text-xs font-bold shadow hover:bg-rose-500/20 transition-all whitespace-nowrap"
            >
              Log Out
            </button>
          </div>
        </div>
      )}

      {/* 2. ORGANIZATION & TEAM TAB */}
      {activeTab === "organization" && (
        <div className="space-y-5 animate-fade-in">
          {/* Workspace Currency Selector */}
          <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Building className="h-4 w-4 text-primary" /> Workspace Currency & Financial Settings
            </h3>
            <form onSubmit={handleSaveCurrency} className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1">
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Primary Workspace Currency</label>
                <select
                  value={orgCurrency}
                  onChange={(e) => setOrgCurrency(e.target.value)}
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="INR">₹ INR — Indian Rupee</option>
                  <option value="USD">$ USD — US Dollar</option>
                  <option value="EUR">€ EUR — Euro</option>
                  <option value="GBP">£ GBP — British Pound</option>
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="CAD">CA$ CAD — Canadian Dollar</option>
                  <option value="SGD">S$ SGD — Singapore Dollar</option>
                  <option value="AUD">A$ AUD — Australian Dollar</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all whitespace-nowrap"
              >
                Save Currency
              </button>
            </form>
            {orgCurrencySaved && (
              <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
                <Check className="h-4 w-4" /> Workspace currency updated successfully!
              </div>
            )}
          </div>

          <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-accent" /> Organization Members ({members.length})
              </h3>
              <span suppressHydrationWarning className="rounded bg-accent/10 px-2.5 py-0.5 text-[10px] font-bold text-accent border border-accent/20">
                {currentOrg?.name} ({currentOrg?.currency || "INR"})
              </span>
            </div>

            {/* Shareable Invite Link Generator (Owners and Admins only) */}
            {currentUserRole === "owner" || currentUserRole === "admin" ? (
              <form onSubmit={handleGenerateInvite} className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1">
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Recipient Email Address (Optional for direct auto-join)</label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. colleague@company.com"
                    className="w-full rounded-xl bg-surface border border-border px-3 py-2 text-xs font-medium text-foreground focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="w-full sm:w-44">
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Select Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                    className="w-full rounded-xl bg-surface border border-border px-3 py-2 text-xs font-semibold text-foreground focus:border-accent focus:outline-none"
                  >
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-foreground shadow hover:bg-indigo-600 transition-all flex items-center justify-center gap-1.5"
                  >
                    <Plus className="h-4 w-4" /> Generate Invite Link
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl bg-surface-muted p-3 text-xs text-muted-foreground border border-border font-medium">
                Invite link generation is restricted to Organization Owners and Admins.
              </div>
            )}

            {/* Pending Invitations Section */}
            {pendingInvites.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-accent" /> Active Invite Links ({pendingInvites.length})
                </h4>

                <div className="space-y-2">
                  {pendingInvites.map((inv) => {
                    const origin = typeof window !== "undefined" ? window.location.origin : "https://foundersneverlies.vercel.app";
                    const inviteUrl = `${origin}/join?token=${inv.token}${inv.email ? `&email=${encodeURIComponent(inv.email)}` : ""}`;
                    const isCopied = copiedInviteToken === inv.token;

                    const displayToken = inv.token.substring(0, 16);
                    return (
                      <div key={inv.id} className="glass-card rounded-xl p-3 border border-border space-y-2 overflow-hidden min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs font-bold text-foreground bg-accent/10 px-2 py-0.5 rounded text-accent border border-accent/20 shrink-0">
                              {displayToken}…
                            </span>
                            {inv.email && (
                              <span className="rounded bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent border border-accent/20 truncate">
                                <Mail className="h-3 w-3 inline mr-0.5" /> {inv.email}
                              </span>
                            )}
                            <span className="rounded bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground uppercase border border-border shrink-0">
                              {inv.role}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyInviteToken(inv.token, inv.email)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all flex items-center gap-1 ${
                                isCopied ? "bg-emerald-500 text-white" : "bg-surface border border-border text-foreground hover:border-accent"
                              }`}
                            >
                              {isCopied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3 text-accent" />}
                              {isCopied ? "Copied Link!" : "Copy Link"}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRevokeInvite(inv)}
                              className="rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 p-1 hover:bg-rose-500/20"
                              title="Revoke Invite Token"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground min-w-0">
                          <span className="truncate font-mono">{inviteUrl}</span>
                          <span className="shrink-0">Expires {new Date(inv.expires_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Members List */}
            <div className="space-y-2 pt-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-surface-muted p-3 text-xs border border-border"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative h-8 w-8 overflow-hidden rounded-full shrink-0">
                      <Image
                        src={m.user_avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"}
                        alt={m.user_name || "Member"}
                        fill
                        unoptimized
                        sizes="32px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-foreground truncate">{m.user_name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{m.user_email}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {m.role === "owner" ? (
                      <span className="rounded-lg bg-surface border border-border px-2.5 py-1 text-[11px] font-bold text-muted-foreground capitalize">
                        Owner
                      </span>
                    ) : currentUserRole === "owner" || currentUserRole === "admin" ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m, e.target.value as OrgRole)}
                        className="rounded-lg bg-surface border border-border px-2 py-1 text-[11px] font-semibold text-primary capitalize focus:outline-none"
                      >
                        <option value="admin">Admin</option>
                        <option value="member">Member</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    ) : (
                      <span className="rounded-lg bg-surface border border-border px-2.5 py-1 text-[11px] font-bold text-muted-foreground capitalize">
                        {m.role}
                      </span>
                    )}

                    {(currentUserRole === "owner" || currentUserRole === "admin") && m.role !== "owner" && (
                      <button
                        onClick={() => setDeletingMember(m)}
                        className="rounded p-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                        title="Remove member"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. PREFERENCES & THEME TAB */}
      {activeTab === "preferences" && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-border space-y-3">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-500" /> Appearance Theme
            </h3>
            <p className="text-xs text-muted-foreground">Choose your visual aesthetic across all Foundry workspaces</p>

            <div className="grid grid-cols-3 gap-3 pt-1">
              {[
                { id: "system", label: "System", icon: Laptop },
                { id: "light", label: "Light Theme", icon: Sun },
                { id: "dark", label: "Dark Theme", icon: Moon },
              ].map((t) => {
                const Icon = t.icon;
                const isActive = theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id as ThemeMode)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-xl py-3 px-2 sm:px-4 text-xs font-bold transition-all border ${
                      isActive
                        ? "bg-primary text-primary-foreground border-primary shadow-md"
                        : "bg-surface text-muted-foreground border-border hover:text-foreground hover:bg-surface-muted"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 border border-blue-500/20 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <BrandLogo size={40} className="h-10 w-10 rounded-xl" />
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Download className="h-4 w-4 text-primary" /> Install Foundry PWA
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Add Foundry to your home screen for instantaneous loading and offline entry.
                </p>
              </div>
            </div>
            <button
              onClick={() => alert("Foundry is PWA ready! Tap 'Add to Home Screen' in your browser menu.")}
              className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all whitespace-nowrap"
            >
              Install App
            </button>
          </div>
        </div>
      )}

      {/* 4. CATEGORIES TAB */}
      {activeTab === "categories" && <CategoriesManager />}

      {/* 5. INTEGRATIONS & ZOHO TAB */}
      {activeTab === "integrations" && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-primary border border-blue-500/20">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Zoho Books Account Mappings</h3>
                  <p className="text-xs text-muted-foreground">Map Foundry categories to exact Zoho Books Chart of Accounts</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveMapping} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder="Foundry Category"
                className="rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
              <input
                type="text"
                required
                value={newZohoAcc}
                onChange={(e) => setNewZohoAcc(e.target.value)}
                placeholder="Zoho Expense Account"
                className="rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center justify-center gap-1 rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
              >
                <Plus className="h-4 w-4" /> Save Mapping
              </button>
            </form>

            {mappingSaved && (
              <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" /> Mapping updated! Future Zoho exports will resolve this account.
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Active Mappings ({mappings.length})</div>
              <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-surface">
                {mappings.map((m) => (
                  <div key={m.category} className="flex items-center justify-between gap-2 p-2.5 text-xs min-w-0">
                    <span className="font-bold text-foreground truncate min-w-0">{m.category}</span>
                    <span className="text-primary font-semibold truncate shrink-0 max-w-[50%]">→ {m.zoho_account}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <CalendarIntegrationStatus />
        </div>
      )}

      {/* 5. DANGER ZONE TAB */}
      {activeTab === "danger" && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 border border-rose-500/30 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" /> Organization Danger Zone
            </h3>

            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="text-xs font-bold text-foreground">Leave Organization</div>
                <div className="text-[11px] text-muted-foreground">Relinquish your membership from {currentOrg?.name}.</div>
              </div>
              <button
                onClick={() => setIsLeaveOrgOpen(true)}
                className="rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-3.5 py-2 text-xs font-bold hover:bg-amber-500/20 transition-all"
              >
                Leave Org
              </button>
            </div>

            {currentUserRole === "owner" ? (
              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div>
                  <div className="text-xs font-bold text-rose-600 dark:text-rose-400">Permanently Delete Organization</div>
                  <div className="text-[11px] text-muted-foreground">Atomic deletion of {currentOrg?.name} and all projects, ledger entries, and tasks.</div>
                </div>
                <button
                  onClick={() => setIsDeleteOrgOpen(true)}
                  className="rounded-xl bg-rose-600 dark:bg-rose-500 text-white px-3.5 py-2 text-xs font-bold shadow hover:bg-rose-700 transition-all"
                >
                  Delete Org
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-border text-[11px] text-muted-foreground font-semibold text-rose-500/80">
                Organization deletion is restricted to the Organization Owner.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={isLogoutOpen}
        title="Log Out of Foundry?"
        description="You will be signed out of your current Supabase session on this device."
        confirmLabel="Log Out"
        variant="destructive"
        onConfirm={handleConfirmLogout}
        onClose={() => setIsLogoutOpen(false)}
      />

      <ConfirmDialog
        isOpen={deletingMember !== null}
        title={`Remove ${deletingMember?.user_name}?`}
        description={deletingMember ? `${deletingMember.user_name} will lose access to ${currentOrg?.name}. Historical transactions will remain preserved.` : ""}
        confirmLabel="Remove Member"
        variant="destructive"
        onConfirm={handleConfirmRemoveMember}
        onClose={() => setDeletingMember(null)}
      />

      <ConfirmDialog
        isOpen={isLeaveOrgOpen}
        title={`Leave ${currentOrg?.name}?`}
        description="You will lose access to this organization and its projects."
        confirmLabel="Leave Organization"
        variant="destructive"
        onConfirm={handleConfirmLeaveOrg}
        onClose={() => setIsLeaveOrgOpen(false)}
      />

      <ConfirmDialog
        isOpen={isDeleteOrgOpen}
        title={`Permanently Delete ${currentOrg?.name}?`}
        description={
          <div>
            <p className="text-rose-600 dark:text-rose-400 font-bold">This operation is irreversible!</p>
            <p className="mt-1">All projects, financial ledger entries, task trees, notes, and attachments will be deleted.</p>
          </div>
        }
        confirmLabel="Delete Organization"
        variant="destructive"
        requireMatchText={currentOrg?.name}
        onConfirm={handleConfirmDeleteOrg}
        onClose={() => setIsDeleteOrgOpen(false)}
      />
    </div>
  );
}
