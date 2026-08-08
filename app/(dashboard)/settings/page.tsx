"use client";

import { useState, useEffect } from "react";
import { MockStore } from "@/lib/mock-store";
import { useTheme, ThemeMode } from "@/components/theme-provider";
import { OrganizationMember, OrgRole, CalendarIntegration, AccountMapping } from "@/types";
import { Settings, ShieldCheck, Mail, UserPlus, Download, CheckCircle2, Calendar, Link2, Unlink, ArrowLeft, Sun, Moon, Laptop, FileSpreadsheet, Plus, Check, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const currentOrgId = MockStore.getSelectedOrgId();
  const orgs = MockStore.getOrganizations();
  const currentOrg = orgs.find((o) => o.id === currentOrgId) || orgs[0];

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [integration, setIntegration] = useState<CalendarIntegration>({
    id: "ci_1",
    user_id: "usr_1",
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
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    setMembers(MockStore.getOrgMembers(currentOrgId));
    setIntegration(MockStore.getCalendarIntegration("usr_1"));
    setMappings(MockStore.getAccountMappings(currentOrgId));
  }, [currentOrgId]);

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
    const updated = MockStore.setCalendarIntegration("usr_1", nextState);
    setIntegration(updated);
  };

  const handleRoleChange = (memberId: string, role: OrgRole) => {
    MockStore.updateMemberRole(memberId, role);
    setMembers(MockStore.getOrgMembers(currentOrgId));
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    MockStore.inviteMember(currentOrgId, inviteEmail.trim(), inviteRole);
    setInvited(true);
    setInviteEmail("");
    setTimeout(() => setInvited(false), 4000);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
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
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>Manage your identity, theme, Zoho account mappings & {currentOrg ? currentOrg.name : "Organization"} team</p>
          </div>
        </div>
      </div>

      {/* 1. Founder Account */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 overflow-hidden rounded-full ring-2 ring-primary/40 shrink-0">
              <Image
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
                alt="Alex Founder"
                fill
                sizes="48px"
                className="object-cover"
              />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                Alex Founder
                <ShieldCheck className="h-4 w-4 text-primary" />
              </h3>
              <p className="text-xs text-muted-foreground">alex@foundry.app</p>
            </div>
          </div>

          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Google OAuth Active
          </span>
        </div>
      </div>

      {/* 2. Zoho Books Account Mappings (Phase 6) */}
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

      {/* 3. Appearance Theme Selector */}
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

      {/* 4. Google Calendar Integration Card */}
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

        {integration.is_connected && (
          <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5" /> Connected! Foundry calendar events automatically sync to your primary Google Calendar.
          </div>
        )}
      </div>

      {/* 5. Member Management & Roles */}
      <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-accent" /> Organization Members ({members.length})
          </h3>
          <span className="rounded bg-accent/10 px-2.5 py-0.5 text-[10px] font-bold text-accent border border-accent/20">
            {currentOrg?.name}
          </span>
        </div>

        {/* Invite Form */}
        <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="w-full rounded-xl bg-surface border border-border py-2.5 pl-10 pr-4 text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none"
            />
          </div>

          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as OrgRole)}
            className="rounded-xl bg-surface border border-border px-3 py-2.5 text-xs text-foreground focus:border-accent focus:outline-none"
          >
            <option value="admin">Admin</option>
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
          </select>

          <button
            type="submit"
            className="rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-accent-foreground shadow hover:bg-indigo-600 transition-all"
          >
            Send Invite
          </button>
        </form>

        {invited && (
          <div className="rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="h-4 w-4" /> Teammate invite sent successfully!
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
                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value as OrgRole)}
                  className="rounded-lg bg-surface border border-border px-2 py-1 text-[11px] font-semibold text-primary capitalize focus:outline-none"
                >
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 6. PWA Install Banner */}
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

      {/* 7. Reset Workspace / Clear Demo Data */}
      <div className="glass-card rounded-2xl p-5 border border-rose-500/20 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" /> Start Clean Ledger (Clear Demo Data)
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Wipe sample demo transactions, notes, tasks, and events to begin live testing with your team.
          </p>
        </div>
        <button
          onClick={() => {
            if (confirm("Are you sure you want to clear all sample demo data and start with a clean ledger?")) {
              MockStore.clearDemoData();
              window.location.reload();
            }
          }}
          className="rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-4 py-2.5 text-xs font-bold shadow hover:bg-rose-500/20 transition-all whitespace-nowrap"
        >
          Clear Demo Data
        </button>
      </div>
    </div>
  );
}
