"use client";

import { useState } from "react";
import { UserPlus, Sparkles, CheckCircle2, ShieldCheck } from "lucide-react";

export default function JoinPage() {
  const [token, setToken] = useState("");
  const [accepted, setAccepted] = useState(false);

  const handleAccept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setAccepted(true);
    setTimeout(() => {
      window.location.href = "/";
    }, 2000);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="glass-card w-full max-w-md rounded-3xl border border-white/15 p-6 sm:p-8 shadow-2xl space-y-6 animate-fade-in">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 font-bold text-white shadow-lg shadow-purple-500/30">
            <UserPlus className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">Join Organization</h1>
          <p className="text-xs text-slate-400">Accept team invitation token to join your co-founder's workspace.</p>
        </div>

        <form onSubmit={handleAccept} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Invitation Token</label>
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="e.g. tok_92f8a7..."
              className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-3 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none"
              autoFocus
            />
          </div>

          {accepted && (
            <div className="rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400 border border-emerald-500/20 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" /> Invitation accepted! Redirecting to workspace...
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => (window.location.href = "/onboarding")}
              className="flex-1 rounded-2xl bg-slate-900 py-3 text-xs font-semibold text-slate-400 border border-white/10 hover:text-white"
            >
              Decline
            </button>
            <button
              type="submit"
              className="flex-2 rounded-2xl bg-purple-600 py-3 text-xs font-bold text-white shadow-lg shadow-purple-500/30 hover:bg-purple-500 transition-all"
            >
              Accept Invitation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
