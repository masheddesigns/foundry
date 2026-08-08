"use client";

import { useState, useEffect } from "react";
import { MockStore } from "@/lib/mock-store";
import { Organization } from "@/types";
import { Building2, ChevronDown, Check, Plus, UserPlus, X } from "lucide-react";

interface OrgSwitcherProps {
  onOrgChange?: () => void;
}

export function OrgSwitcher({ onOrgChange }: OrgSwitcherProps) {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [isJoinOpen, setIsJoinOpen] = useState<boolean>(false);

  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgDesc, setNewOrgDesc] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [joinSuccess, setJoinSuccess] = useState(false);

  useEffect(() => {
    setMounted(true);
    const list = MockStore.getOrganizations();
    setOrgs(list);
    setSelectedOrgId(MockStore.getSelectedOrgId());
  }, []);

  const currentOrg = orgs.find((o) => o.id === selectedOrgId) || orgs[0];

  const handleSelectOrg = (id: string) => {
    setSelectedOrgId(id);
    MockStore.setSelectedOrgId(id);
    setIsOpen(false);
    if (onOrgChange) onOrgChange();
    window.location.reload();
  };

  const handleCreateOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    const created = MockStore.addOrganization(newOrgName.trim(), newOrgDesc.trim());
    setOrgs(MockStore.getOrganizations());
    setSelectedOrgId(created.id);
    setNewOrgName("");
    setNewOrgDesc("");
    setIsCreateOpen(false);
    window.location.reload();
  };

  const handleJoinOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteToken.trim()) return;
    setJoinSuccess(true);
    setTimeout(() => {
      setJoinSuccess(false);
      setIsJoinOpen(false);
      setInviteToken("");
    }, 2000);
  };

  if (!mounted) {
    return (
      <div className="h-8 w-28 rounded-xl bg-slate-900/80 animate-pulse border border-white/10" />
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 rounded-xl bg-slate-900/80 px-2.5 py-1.5 text-xs font-bold text-white border border-white/10 hover:border-blue-500/40 hover:bg-slate-800 transition-all"
      >
        <Building2 className="h-3.5 w-3.5 text-blue-400" />
        <span className="max-w-[100px] truncate sm:max-w-[140px]">
          {currentOrg ? currentOrg.name : "Select Org"}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {/* Organization Switcher Dropdown */}
      {isOpen && (
        <div className="absolute left-0 top-11 z-50 w-56 glass-card rounded-2xl border border-white/15 p-2 shadow-2xl animate-slide-up">
          <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Organizations
          </div>

          <div className="space-y-1">
            {orgs.map((o) => (
              <button
                key={o.id}
                onClick={() => handleSelectOrg(o.id)}
                className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                  o.id === selectedOrgId
                    ? "bg-blue-600/20 text-blue-400 font-semibold"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{o.name}</span>
                </div>
                {o.id === selectedOrgId && <Check className="h-3.5 w-3.5 text-blue-400" />}
              </button>
            ))}
          </div>

          <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
            <button
              onClick={() => {
                setIsOpen(false);
                setIsCreateOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-blue-400 hover:bg-blue-500/10 transition-colors font-medium"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Organization</span>
            </button>

            <button
              onClick={() => {
                setIsOpen(false);
                setIsJoinOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-purple-400 hover:bg-purple-500/10 transition-colors font-medium"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Join Organization</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Organization Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-card w-full max-w-sm rounded-2xl border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-400" /> Create Organization
              </h3>
              <button onClick={() => setIsCreateOpen(false)} className="rounded-lg p-1 text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-400">Organization Name</label>
                <input
                  type="text"
                  required
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="e.g. DailyUsable Corp"
                  className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400">Description (Optional)</label>
                <input
                  type="text"
                  value={newOrgDesc}
                  onChange={(e) => setNewOrgDesc(e.target.value)}
                  placeholder="Brief summary of ventures"
                  className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/30 hover:bg-blue-500 transition-all"
              >
                Create Workspace (Owner)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Join Organization Modal */}
      {isJoinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-card w-full max-w-sm rounded-2xl border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-purple-400" /> Join Organization
              </h3>
              <button onClick={() => setIsJoinOpen(false)} className="rounded-lg p-1 text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleJoinOrg} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-400">Invitation Token or Code</label>
                <input
                  type="text"
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste invitation token (e.g. tok_x82f...)"
                  className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-purple-500 focus:outline-none"
                  autoFocus
                />
              </div>

              {joinSuccess && (
                <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-400 border border-emerald-500/20">
                  ✓ Token validated! Organization membership granted.
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-purple-600 py-2.5 text-xs font-bold text-white shadow-md shadow-purple-500/30 hover:bg-purple-500 transition-all"
              >
                Accept & Join Organization
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
