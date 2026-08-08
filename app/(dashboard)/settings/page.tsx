"use client";

import { useState, useEffect } from "react";
import { MockStore } from "@/lib/mock-store";
import { OrganizationMember, OrgRole, CalendarIntegration } from "@/types";
import { Settings, ShieldCheck, Mail, UserPlus, Download, CheckCircle2, Calendar, Link2, Unlink, ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function SettingsPage() {
  const currentOrgId = MockStore.getSelectedOrgId();
  const orgs = MockStore.getOrganizations();
  const currentOrg = orgs.find((o) => o.id === currentOrgId) || orgs[0];

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [integration, setIntegration] = useState<CalendarIntegration>(() => MockStore.getCalendarIntegration("usr_1"));

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("member");
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    setMembers(MockStore.getOrgMembers(currentOrgId));
    setIntegration(MockStore.getCalendarIntegration("usr_1"));
  }, [currentOrgId]);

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
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>

        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-400" /> Settings & Workspace Management
            </h2>
            <p className="text-xs text-slate-400">Manage {currentOrg ? currentOrg.name : "Organization"} members, integrations & PWA</p>
          </div>
        </div>
      </div>

      {/* Auth Account */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 overflow-hidden rounded-full ring-2 ring-blue-500/40">
              <Image
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
                alt="Alex Founder"
                fill
                sizes="48px"
                className="object-cover"
              />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                Alex Founder
                <ShieldCheck className="h-4 w-4 text-blue-400" />
              </h3>
              <p className="text-xs text-slate-400">alex@foundry.app</p>
            </div>
          </div>

          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Google OAuth Active
          </span>
        </div>
      </div>

      {/* Google Calendar Integration Card */}
      <div className="glass-card rounded-2xl p-5 border border-blue-500/20 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                Google Calendar Integration
              </h3>
              <p className="text-xs text-slate-400">One-way sync (Foundry events → Google Calendar)</p>
            </div>
          </div>

          <button
            onClick={handleToggleGoogleCalendar}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
              integration.is_connected
                ? "bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20"
                : "bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-500"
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
          <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5" /> Connected! Foundry calendar events will automatically push to your primary Google Calendar.
          </div>
        )}
      </div>

      {/* Member Management & Roles */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-purple-400" /> Organization Members ({members.length})
          </h3>
          <span className="rounded bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-400 border border-purple-500/20">
            {currentOrg?.name}
          </span>
        </div>

        {/* Invite Form */}
        <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none"
            />
          </div>

          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as OrgRole)}
            className="rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2.5 text-xs text-white focus:border-purple-500 focus:outline-none"
          >
            <option value="admin">Admin</option>
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
          </select>

          <button
            type="submit"
            className="rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-purple-500/20 hover:bg-purple-500 transition-all"
          >
            Send Invite
          </button>
        </form>

        {invited && (
          <div className="rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="h-4 w-4" /> Teammate invite sent successfully!
          </div>
        )}

        {/* Members List */}
        <div className="space-y-2 pt-2">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-xl bg-slate-900/60 p-3 text-xs border border-white/5"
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
                  <div className="font-bold text-white">{m.user_name}</div>
                  <div className="text-[11px] text-slate-400">{m.user_email}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value as OrgRole)}
                  className="rounded-lg bg-slate-950/80 border border-white/10 px-2 py-1 text-[11px] font-semibold text-blue-400 capitalize focus:outline-none"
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

      {/* PWA Install Banner */}
      <div className="glass-card rounded-2xl p-5 border border-blue-500/20 bg-gradient-to-r from-slate-900 via-blue-950/20 to-slate-900 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Download className="h-4 w-4 text-blue-400" /> Install Foundry PWA
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Add Foundry to your home screen for instantaneous loading and offline entry.
          </p>
        </div>
        <button
          onClick={() => alert("Foundry is PWA ready! Tap 'Add to Home Screen' in your browser menu.")}
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 transition-all whitespace-nowrap"
        >
          Install App
        </button>
      </div>
    </div>
  );
}
