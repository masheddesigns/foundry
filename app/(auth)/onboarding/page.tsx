"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { Building2, Sparkles, UserPlus, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";

export default function OnboardingPage() {
  const [step, setStep] = useState<"choice" | "create" | "invite">("choice");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [createdOrgId, setCreatedOrgId] = useState("");
  const [invited, setInvited] = useState(false);

  const handleCreateOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const org = MockStore.addOrganization(name.trim(), description.trim());
    setCreatedOrgId(org.id);
    setStep("invite");
  };

  const handleSendInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !createdOrgId) return;
    MockStore.inviteMember(createdOrgId, inviteEmail.trim(), "member");
    setInvited(true);
    setInviteEmail("");
    setTimeout(() => setInvited(false), 3000);
  };

  const handleComplete = () => {
    window.location.href = "/";
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="glass-card w-full max-w-md rounded-3xl border border-white/15 p-6 sm:p-8 shadow-2xl space-y-6 animate-fade-in">
        {/* Brand */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 font-bold text-white shadow-lg shadow-blue-500/30">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">Welcome to Foundry</h1>
          <p className="text-xs text-slate-400">Set up your workspace to manage founder finances, tasks, and notes.</p>
        </div>

        {/* Step 1: Choice */}
        {step === "choice" && (
          <div className="space-y-3 pt-2">
            <button
              onClick={() => setStep("create")}
              className="flex w-full items-center justify-between rounded-2xl bg-slate-900/90 p-4 border border-white/10 hover:border-blue-500/50 hover:bg-blue-950/20 transition-all text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Create an Organization</div>
                  <div className="text-[11px] text-slate-400">Start a new venture workspace as Owner</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
            </button>

            <button
              onClick={() => (window.location.href = "/join")}
              className="flex w-full items-center justify-between rounded-2xl bg-slate-900/90 p-4 border border-white/10 hover:border-purple-500/50 hover:bg-purple-950/20 transition-all text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Join an Organization</div>
                  <div className="text-[11px] text-slate-400">Enter invite token sent by your co-founder</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all" />
            </button>
          </div>
        )}

        {/* Step 2: Create Organization Form */}
        {step === "create" && (
          <form onSubmit={handleCreateOrg} className="space-y-4 pt-2 animate-fade-in">
            <div>
              <label className="text-xs font-semibold text-slate-400">Organization Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. DailyUsable Corp"
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-3 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
                autoFocus
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400">Description (Optional)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Product ventures & startup treasury"
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-3 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 py-3 text-xs font-bold text-white shadow-lg shadow-blue-500/30 transition-transform active:scale-[0.98]"
            >
              Create Workspace & Continue <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Step 3: Invite Team Members */}
        {step === "invite" && (
          <div className="space-y-4 pt-2 animate-fade-in">
            <div className="rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" /> Organization created! You are the Owner.
            </div>

            <form onSubmit={handleSendInvite} className="space-y-3">
              <label className="text-xs font-semibold text-slate-400">Invite Team Member</label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="co-founder@startup.com"
                  className="flex-1 rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-purple-500/20 hover:bg-purple-500 transition-all"
                >
                  Invite
                </button>
              </div>

              {invited && (
                <p className="text-[11px] font-semibold text-emerald-400">
                  ✓ Invitation sent successfully!
                </p>
              )}
            </form>

            <button
              onClick={handleComplete}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-500/30 hover:bg-blue-500 transition-all"
            >
              Enter Workspace →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
