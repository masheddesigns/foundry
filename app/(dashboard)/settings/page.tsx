"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { useTheme, ThemeMode } from "@/components/theme-provider";
import { OrganizationMember, OrgRole, CalendarIntegration, AccountMapping, Profile, OrganizationInvite } from "@/types";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Settings, ShieldCheck, Mail, UserPlus, Download, CheckCircle2, Calendar, Link2, Unlink, ArrowLeft, Sun, Moon, Laptop, FileSpreadsheet, Plus, Check, Trash2, LogOut, User, Building, ShieldAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { fetchAndMergeOrgMembers, pushOrgCreationToSupabase, deleteOrgFromSupabase, updateMemberRoleInSupabase, deleteMemberFromSupabase, createInviteInSupabase, revokeInviteInSupabase, ensureUuid } from "@/lib/supabase-sync";
import { signOutUser } from "@/lib/supabase-client";

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const currentOrgId = MockStore.getSelectedOrgId();
  const orgs = MockStore.getOrganizations();
  const currentOrg = orgs.find((o) => o.id === currentOrgId) || orgs[0];

  const [activeTab, setActiveTab] = useState<"account" | "organization" | "preferences" | "integrations" | "danger">("account");

  const [profile, setProfile] = useState<Profile>({
    id: "",
    name: "Founder",
    email: "",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=foundry",
  });
  const [editingName, setEditingName] = useState(profile.name);
  const [profileSaved, setProfileSaved] = useState(false);

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [integration, setIntegration] = useState<CalendarIntegration>({
    id: "ci_1",
    user_id: "",
    provider: "google",
    is_connected: true,
    created_at: new Date().toISOString(),
  });

  const [mappings, setMappings] = useState<AccountMapping[]>([]);
  const [newCat, setNewCat] = useState("Marketing & Ads");
  const [newZohoAcc, setNewZohoAcc] = useState("Advertising Expense");
  const [mappingSaved, setMappingSaved] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("member");
  const [pendingInvites, setPendingInvites] = useState<OrganizationInvite[]>([]);
  const [copiedInviteToken, setCopiedInviteToken] = useState<string | null>(null);

  const [orgCurrency, setOrgCurrency] = useState<string>(currentOrg?.currency || "INR");
  const [orgCurrencySaved, setOrgCurrencySaved] = useState<boolean>(false);

  useEffect(() => {
    if (currentOrg?.currency) {
      setOrgCurrency(currentOrg.currency);
    }
  }, [currentOrg?.id, currentOrg?.currency]);

  // Modal states
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [deletingMember, setDeletingMember] = useState<OrganizationMember | null>(null);
  const [isLeaveOrgOpen, setIsLeaveOrgOpen] = useState(false);
  const [isDeleteOrgOpen, setIsDeleteOrgOpen] = useState(false);

  const [activeProviders, setActiveProviders] = useState<{ email: boolean; google: boolean; github: boolean }>({
    email: true,
    google: false,
    github: false,
  });

  // Calculate current user role in active organization for RBAC UI gating
  const isOrgCreator = currentOrg?.created_by === profile.id || (profile.id && currentOrg?.created_by && ensureUuid(currentOrg.created_by) === profile.id);
  const foundMemberRole = members.find((m) => m.user_id === profile.id || (m.user_email && profile.email && m.user_email.toLowerCase() === profile.email.toLowerCase()))?.role as OrgRole;
  const currentUserRole: OrgRole = isOrgCreator ? "owner" : (foundMemberRole || "member");

  const loadPendingInvites = (orgId: string) => {
    const stored = localStorage.getItem("foundry_org_invites");
    if (stored) {
      const all: OrganizationInvite[] = JSON.parse(stored);
      setPendingInvites(all.filter((i) => i.organization_id === orgId && !i.accepted_at));
    }
  };

  useEffect(() => {
    async function loadUserData() {
      const { getCurrentSession, resolveUserProfile } = await import("@/lib/supabase-client");
      const session = await getCurrentSession();
      const user = session?.user;

      if (user) {
        const resolved = await resolveUserProfile(user);
        if (resolved) {
          setProfile(resolved);
          setEditingName(resolved.name || "");
          if (currentOrg) {
            pushOrgCreationToSupabase(currentOrg, resolved.id, resolved.name, resolved.email, resolved.avatar || "");
          }
        }
      } else {
        const currentProf = MockStore.getCurrentProfile();
        if (currentProf) {
          setProfile(currentProf);
          setEditingName(currentProf.name || "");
          if (currentOrg) {
            pushOrgCreationToSupabase(currentOrg, currentProf.id, currentProf.name, currentProf.email, currentProf.avatar || "");
          }
        }
      }

      const targetUserId = user?.id || MockStore.getCurrentProfile()?.id || "";

      // Merge members across browsers
      if (currentOrgId) {
        const merged = await fetchAndMergeOrgMembers(currentOrgId);
        setMembers(merged.length > 0 ? merged : MockStore.getOrgMembers(currentOrgId));
      } else {
        setMembers(MockStore.getOrgMembers(currentOrgId));
      }

      setIntegration(MockStore.getCalendarIntegration(targetUserId));
      setMappings(MockStore.getAccountMappings(currentOrgId));
      loadPendingInvites(currentOrgId);
    }

    loadUserData();

    // Live polling & window focus sync so member list updates dynamically across devices
    const intervalId = setInterval(() => {
      if (currentOrgId) {
        fetchAndMergeOrgMembers(currentOrgId).then((merged) => {
          if (merged && merged.length > 0) setMembers(merged);
        });
      }
    }, 4000);

    const onFocus = () => {
      if (currentOrgId) {
        fetchAndMergeOrgMembers(currentOrgId).then((merged) => {
          if (merged && merged.length > 0) setMembers(merged);
        });
      }
    };
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, [currentOrgId]);

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetOrgId = currentOrg?.id || currentOrgId || MockStore.getSelectedOrgId();
    if (!targetOrgId) return;

    const targetEmail = inviteEmail.trim().toLowerCase();
    const role = inviteRole === "owner" ? "member" : inviteRole;
    const expiresAt = new Date(Date.now() + 86400000 * 7).toISOString();
    const token = await createInviteInSupabase(targetOrgId, targetEmail, role, profile?.id || "");
    const finalToken = token || `INV_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    const newInvite: OrganizationInvite = {
      id: `inv_${Date.now()}`,
      organization_id: targetOrgId,
      email: targetEmail,
      role,
      token: finalToken,
      expires_at: expiresAt,
      invited_by: profile.id,
      created_at: new Date().toISOString(),
    };

    const stored = localStorage.getItem("foundry_org_invites");
    const allInvites: OrganizationInvite[] = stored ? JSON.parse(stored) : [];
    allInvites.unshift(newInvite);
    localStorage.setItem("foundry_org_invites", JSON.stringify(allInvites));

    setInviteEmail("");
    loadPendingInvites(targetOrgId);
  };

  const handleCopyInviteToken = (token: string, recipientEmail: string = "") => {
    let inviteUrl = `${window.location.origin}/join?token=${encodeURIComponent(token)}`;
    if (recipientEmail) {
      inviteUrl += `&email=${encodeURIComponent(recipientEmail)}`;
    }
    navigator.clipboard.writeText(inviteUrl);
    setCopiedInviteToken(token);
    setTimeout(() => setCopiedInviteToken(null), 2500);
  };

  const handleRevokeInvite = async (inviteId: string) => {
    const stored = localStorage.getItem("foundry_org_invites");
    if (!stored) return;
    try {
      const allInvites: OrganizationInvite[] = JSON.parse(stored);
      const target = allInvites.find((i) => i.id === inviteId);
      if (target?.token) {
        await revokeInviteInSupabase(target.token);
      }
      const updated = allInvites.map((inv) => (inv.id === inviteId ? { ...inv, revoked_at: new Date().toISOString() } : inv));
      localStorage.setItem("foundry_org_invites", JSON.stringify(updated));
      loadPendingInvites(currentOrgId);
    } catch {}
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingName.trim()) return;
    const updated = MockStore.updateProfile(profile.id, { name: editingName.trim() });
    if (updated) {
      setProfile(updated);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    }
  };

  const handleSaveCurrency = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOrgId || !orgCurrency) return;
    MockStore.updateOrganization(currentOrgId, { currency: orgCurrency });
    setOrgCurrencySaved(true);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("storage"));
    }
    setTimeout(() => {
      setOrgCurrencySaved(false);
      window.location.reload();
    }, 300);
  };

  const handleSaveMapping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.trim() || !newZohoAcc.trim()) return;
    MockStore.setAccountMapping(currentOrgId, newCat.trim(), newZohoAcc.trim());
    setMappings(MockStore.getAccountMappings(currentOrgId));
    setMappingSaved(true);
    setTimeout(() => setMappingSaved(false), 3000);
  };

  const handleToggleGoogleCalendar = () => {
    const nextState = !integration.is_connected;
    const targetUserId = profile?.id || MockStore.getCurrentProfile()?.id || "";
    const updated = MockStore.setCalendarIntegration(targetUserId, nextState);
    setIntegration(updated);
  };

  const handleRoleChange = async (memberId: string, role: OrgRole) => {
    MockStore.updateMemberRole(memberId, role);
    const targetMember = members.find((m) => m.id === memberId);
    if (targetMember && currentOrgId) {
      await updateMemberRoleInSupabase(currentOrgId, targetMember.user_id, role);
    }
    setMembers(MockStore.getOrgMembers(currentOrgId));
  };

  const handleConfirmLogout = async () => {
    setIsLogoutOpen(false);
    await signOutUser();
    window.location.href = "/login";
  };

  const handleConfirmRemoveMember = async () => {
    if (!deletingMember) return;
    MockStore.removeOrgMember(deletingMember.id);
    if (currentOrgId && deletingMember.user_id) {
      await deleteMemberFromSupabase(currentOrgId, deletingMember.user_id);
    }
    setDeletingMember(null);
    setMembers(MockStore.getOrgMembers(currentOrgId));
  };

  const handleConfirmLeaveOrg = async () => {
    if (currentOrgId && profile.id) {
      await deleteMemberFromSupabase(currentOrgId, profile.id);
    }
    const success = MockStore.leaveOrganization(currentOrgId, profile.id);
    setIsLeaveOrgOpen(false);
    if (success) {
      window.location.href = "/";
    }
  };

  const handleConfirmDeleteOrg = async () => {
    if (currentOrgId) {
      await deleteOrgFromSupabase(currentOrgId);
    }
    MockStore.deleteOrganization(currentOrgId);
    setIsDeleteOrgOpen(false);
    window.location.href = "/onboarding";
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
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-surface-muted p-1 border border-border w-fit">
        {[
          { id: "account", label: "Account & Profile", icon: User },
          { id: "organization", label: "Organization & Team", icon: Building },
          { id: "preferences", label: "Preferences & Theme", icon: Sun },
          { id: "integrations", label: "Integrations & Zoho", icon: FileSpreadsheet },
          { id: "danger", label: "Danger Zone", icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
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
                  src={profile.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"}
                  alt={profile.name}
                  fill
                  unoptimized
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-1.5">
                  {profile.name}
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </h3>
                <p className="text-xs text-muted-foreground">{profile.email}</p>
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
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Email (Managed by Supabase Auth)</label>
                <input
                  type="email"
                  disabled
                  value={profile.email}
                  className="mt-1 w-full rounded-xl bg-surface-muted border border-border p-2.5 text-xs text-muted-foreground cursor-not-allowed opacity-75"
                />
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
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground">Passwordless Email OTP</span>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Verified ({profile.email})</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground">Google OAuth 2.0</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-bold border ${activeProviders.google ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                  {activeProviders.google ? "Connected" : "Available"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-muted border border-border">
                <span className="font-semibold text-foreground">GitHub OAuth</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-bold border ${activeProviders.github ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                  {activeProviders.github ? "Connected" : "Available"}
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
                                ✉️ {inv.email}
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

                            {typeof navigator !== "undefined" && navigator.share && (
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    navigator.share({ title: `Join ${currentOrg?.name} on Foundry`, url: inviteUrl });
                                  } catch {}
                                }}
                                className="rounded-lg bg-surface border border-border p-1 text-muted-foreground hover:text-foreground"
                                title="Share Invite Link"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleRevokeInvite(inv.id)}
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
                  <div className="flex items-center gap-2.5">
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
                    <div>
                      <div className="font-bold text-foreground">{m.user_name}</div>
                      <div className="text-[11px] text-muted-foreground">{m.user_email}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentUserRole === "owner" || currentUserRole === "admin" ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m.id, e.target.value as OrgRole)}
                        className="rounded-lg bg-surface border border-border px-2 py-1 text-[11px] font-semibold text-primary capitalize focus:outline-none"
                      >
                        {currentUserRole === "owner" && <option value="owner">Owner</option>}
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
                    className={`flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-xs font-bold transition-all border ${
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

          <div className="glass-card rounded-2xl p-5 border border-blue-500/20 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Download className="h-4 w-4 text-primary" /> Install Foundry PWA
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Add Foundry to your home screen for instantaneous loading and offline entry.
              </p>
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

      {/* 4. INTEGRATIONS & ZOHO TAB */}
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
                  <div key={m.category} className="flex items-center justify-between p-2.5 text-xs">
                    <span className="font-bold text-foreground">{m.category}</span>
                    <span className="text-primary font-semibold">→ {m.zoho_account}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="glass-card rounded-2xl p-5 border border-blue-500/20 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-primary border border-blue-500/20">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                    Google Calendar Integration
                  </h3>
                  <p className="text-xs text-muted-foreground">One-way sync (Foundry events → Google Calendar)</p>
                </div>
              </div>

              <button
                onClick={handleToggleGoogleCalendar}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  integration.is_connected
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20"
                    : "bg-primary text-primary-foreground shadow-md hover:bg-blue-600"
                }`}
              >
                {integration.is_connected ? (
                  <>
                    <Unlink className="h-3.5 w-3.5" /> Disconnect
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" /> Connect Google Calendar
                  </>
                )}
              </button>
            </div>
          </div>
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
