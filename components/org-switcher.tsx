"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useOrg } from "@/components/org-context";
import { createOrganization } from "@/lib/data";
import { Building2, ChevronDown, Check, Plus, UserPlus, X } from "lucide-react";

interface OrgSwitcherProps {
  onOrgChange?: () => void;
}

export function OrgSwitcher({ onOrgChange }: OrgSwitcherProps) {
  const router = useRouter();
  const { memberships, currentOrg, setActiveOrg, refresh } = useOrg();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [isJoinOpen, setIsJoinOpen] = useState<boolean>(false);

  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgDesc, setNewOrgDesc] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSelectOrg = (id: string) => {
    setActiveOrg(id);
    setIsOpen(false);
    if (onOrgChange) onOrgChange();
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const org = await createOrganization({ name: newOrgName.trim(), description: newOrgDesc.trim() });
      setActiveOrg(org.id);
      await refresh();
      setNewOrgName("");
      setNewOrgDesc("");
      setIsCreateOpen(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to create organization.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinOrg = (e: React.FormEvent) => {
    e.preventDefault();
    const token = inviteToken.trim();
    if (!token) return;
    setIsJoinOpen(false);
    setInviteToken("");
    router.push(`/join?token=${encodeURIComponent(token)}`);
  };

  useEffect(() => {
    if (isCreateOpen || isJoinOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isCreateOpen, isJoinOpen]);

  const currentMembership = memberships.find((m) => m.organization.id === currentOrg?.id);
  const roleLabel = currentMembership?.role ? currentMembership.role.toUpperCase() : "MEMBER";
  const organizations = memberships.map((m) => m.organization);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 rounded-xl bg-surface-muted px-2.5 py-1.5 text-xs font-bold text-foreground border border-border hover:border-primary/40 transition-all"
      >
        <Building2 className="h-3.5 w-3.5 text-primary" />
        <span className="max-w-[100px] truncate sm:max-w-[140px]">
          {currentOrg ? currentOrg.name : "Select Org"}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {/* Organization Switcher Dropdown */}
      {isOpen && (
        <div className="absolute left-0 top-11 z-50 w-56 glass-card rounded-2xl border p-2 shadow-2xl animate-slide-up">
          <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Organizations
          </div>

          <div className="space-y-1">
            {memberships.map((m) => (
              <button
                key={m.organization.id}
                onClick={() => handleSelectOrg(m.organization.id)}
                className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                  m.organization.id === currentOrg?.id
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-foreground hover:bg-surface-muted"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate">{m.organization.name}</span>
                </div>
                {m.organization.id === currentOrg?.id && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            ))}
          </div>

          <div className="mt-2 pt-2 border-t border-border space-y-1">
            <button
              onClick={() => {
                setIsOpen(false);
                setIsCreateOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-primary hover:bg-primary/10 transition-colors font-medium"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Organization</span>
            </button>

            <button
              onClick={() => {
                setIsOpen(false);
                setIsJoinOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-accent hover:bg-accent/10 transition-colors font-medium"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Join Organization</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Organization Modal */}
      {isCreateOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCreateOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in cursor-pointer sm:cursor-default"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-3xl border border-border/80 dark:border-white/10 p-6 shadow-2xl space-y-4 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" /> Create Organization
              </h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="rounded-xl p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Organization Name</label>
                <input
                  type="text"
                  required
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="e.g. Apex Ventures"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-sm sm:text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Description (Optional)</label>
                <input
                  type="text"
                  value={newOrgDesc}
                  onChange={(e) => setNewOrgDesc(e.target.value)}
                  placeholder="Brief summary of ventures"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-sm sm:text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              {errorMessage && (
                <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-2xl bg-primary py-3 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all disabled:opacity-50"
              >
                Create Workspace (Owner)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Join Organization Modal */}
      {isJoinOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsJoinOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in cursor-pointer sm:cursor-default"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-3xl border border-border/80 dark:border-white/10 p-6 shadow-2xl space-y-4 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-accent" /> Join Organization
              </h3>
              <button type="button" onClick={() => setIsJoinOpen(false)} className="rounded-xl p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleJoinOrg} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Invitation Token or Code</label>
                <input
                  type="text"
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste invitation token"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-sm sm:text-xs text-foreground placeholder-muted-foreground focus:border-accent focus:outline-none"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-accent py-3 text-xs font-bold text-accent-foreground shadow-lg hover:bg-indigo-600 transition-all"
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
