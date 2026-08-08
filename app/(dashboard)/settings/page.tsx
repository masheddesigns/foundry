"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { Profile } from "@/types";
import { Settings, ShieldCheck, Mail, UserPlus, Download, CheckCircle2, LogOut } from "lucide-react";
import Image from "next/image";

export default function SettingsPage() {
  const [profiles, setProfiles] = useState<Profile[]>(() => MockStore.getProfiles());
  const [email, setEmail] = useState("");
  const [invited, setInvited] = useState(false);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setInvited(true);
    setEmail("");
    setTimeout(() => setInvited(false), 4000);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-blue-400" /> Settings & Team Workspace
          </h2>
          <p className="text-xs text-slate-400">Account auth, teammate invites, and PWA installation</p>
        </div>
      </div>

      {/* Auth Card */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 overflow-hidden rounded-full ring-2 ring-blue-500/40">
              <Image
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
                alt="Alex Founder"
                fill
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

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Google Auth Active
            </span>
          </div>
        </div>
      </div>

      {/* Invite Teammates by Email */}
      <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-purple-400" /> Invite Teammates
        </h3>
        <p className="text-xs text-slate-400">
          Send an instant email invite to add co-founders or teammates to your Foundry ledger.
        </p>

        <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </div>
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

        {/* Existing team members */}
        <div className="mt-4 pt-3 border-t border-white/5 space-y-2">
          <div className="text-[11px] font-semibold text-slate-400 uppercase">Team Members</div>
          {profiles.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl bg-slate-900/60 p-3 text-xs border border-white/5"
            >
              <div className="flex items-center gap-2.5">
                <div className="relative h-7 w-7 overflow-hidden rounded-full">
                  <Image
                    src={p.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"}
                    alt={p.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="font-semibold text-slate-200">{p.name}</div>
                  <div className="text-[11px] text-slate-400">{p.email}</div>
                </div>
              </div>
              <span className="rounded bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-400">
                Co-Founder
              </span>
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
