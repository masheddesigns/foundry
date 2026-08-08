"use client";

import { useState, useEffect } from "react";
import { MockStore } from "@/lib/mock-store";
import { OrganizationMember, OrgRole, CalendarIntegration } from "@/types";
import { Settings, ShieldCheck, Mail, UserPlus, Download, CheckCircle2, Calendar, Link2, Unlink, X } from "lucide-react";
import Image from "next/image";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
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

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("member");
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMembers(MockStore.getOrgMembers(currentOrgId));
      setIntegration(MockStore.getCalendarIntegration("usr_1"));
    }
  }, [isOpen, currentOrgId]);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-lg rounded-3xl border border-white/15 p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Settings className="h-4 w-4 text-blue-400" /> Founder Profile & Settings
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* User Account Info */}
        <div className="rounded-2xl bg-slate-900/80 p-4 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative h-12 w-12 overflow-hidden rounded-full ring-2 ring-blue-500/40 shrink-0">
                <Image
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
                  alt="Alex Founder"
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                  Alex Founder
                  <ShieldCheck className="h-4 w-4 text-blue-400" />
                </h4>
                <p className="text-xs text-slate-400">alex@foundry.app</p>
              </div>
            </div>

            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Google OAuth
            </span>
          </div>
        </div>

        {/* Google Calendar Integration */}
        <div className="rounded-2xl bg-slate-900/80 p-4 border border-blue-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Google Calendar Sync</h4>
                <p className="text-[11px] text-slate-400">One-way (Foundry → Google)</p>
              </div>
            </div>

            <button
              onClick={handleToggleGoogleCalendar}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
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
                  <Link2 className="h-3.5 w-3.5" /> Connect Google
                </>
              )}
            </button>
          </div>

          {integration.is_connected && (
            <div className="rounded-xl bg-emerald-500/10 p-2 text-[11px] font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Connected to primary Google Calendar.
            </div>
          )}
        </div>

        {/* Member Management & Team Roles */}
        <div className="rounded-2xl bg-slate-900/80 p-4 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5 text-purple-400" /> Organization Members ({members.length})
            </h4>
            <span className="rounded bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-400 border border-purple-500/20">
              {currentOrg?.name}
            </span>
          </div>

          {/* Invite Form */}
          <form onSubmit={handleInvite} className="flex gap-2">
            <div className="relative flex-1">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="co-founder@startup.com"
                className="w-full rounded-xl bg-slate-950/80 border border-white/10 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none"
              />
            </div>

            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as OrgRole)}
              className="rounded-xl bg-slate-950/80 border border-white/10 px-2.5 py-2 text-xs text-white focus:border-purple-500 focus:outline-none"
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>

            <button
              type="submit"
              className="rounded-xl bg-purple-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-purple-500/20 hover:bg-purple-500 transition-all"
            >
              Invite
            </button>
          </form>

          {invited && (
            <div className="rounded-xl bg-emerald-500/10 p-2 text-[11px] font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Teammate invite sent!
            </div>
          )}

          {/* Members List */}
          <div className="space-y-2 pt-1">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl bg-slate-950/60 p-2.5 text-xs border border-white/5"
              >
                <div className="flex items-center gap-2">
                  <div className="relative h-7 w-7 overflow-hidden rounded-full shrink-0">
                    <Image
                      src={m.user_avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"}
                      alt={m.user_name || "Member"}
                      fill
                      sizes="28px"
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <div className="font-bold text-white">{m.user_name}</div>
                    <div className="text-[10px] text-slate-400">{m.user_email}</div>
                  </div>
                </div>

                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value as OrgRole)}
                  className="rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-[10px] font-semibold text-blue-400 capitalize focus:outline-none"
                >
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* PWA Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950/20 to-slate-900 p-4 border border-blue-500/20 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5 text-blue-400" /> Install Foundry PWA
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">Add to home screen for offline access</p>
          </div>
          <button
            onClick={() => alert("Foundry is PWA ready! Tap 'Add to Home Screen' in your browser menu.")}
            className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-blue-500 transition-all"
          >
            Install
          </button>
        </div>
      </div>
    </div>
  );
}
