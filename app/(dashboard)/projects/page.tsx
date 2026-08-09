"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { formatCurrency } from "@/lib/utils";
import { Project, Transaction } from "@/types";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Layers, Plus, ChevronRight, Archive, RotateCcw, Trash2, MoreVertical, Edit3 } from "lucide-react";
import Link from "next/link";

import { deleteProjectFromSupabase, pushProjectToSupabase } from "@/lib/supabase-sync";

export default function ProjectsPage() {
  const currentOrgId = MockStore.getSelectedOrgId();
  const currentOrg = MockStore.getOrganizations().find((o) => o.id === currentOrgId);
  const [showArchived, setShowArchived] = useState(false);
  const projects: Project[] = MockStore.getProjects(undefined, showArchived);
  const transactions: Transaction[] = MockStore.getTransactions();

  const [newProjectName, setNewProjectName] = useState("");
  const [newEmoji, setNewEmoji] = useState("🚀");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const [deletingProject, setDeletingProject] = useState<Project | null>(null);

  const currentProfile = MockStore.getCurrentProfile();
  const members = MockStore.getOrgMembers(currentOrgId);
  const currentMember = members.find(
    (m) =>
      m.user_id === currentProfile?.id ||
      (m.user_email && currentProfile?.email && m.user_email.toLowerCase() === currentProfile.email.toLowerCase())
  );
  const currentUserRole = currentMember?.role || "member";
  const isViewer = currentUserRole === "viewer";

  const calculateProjectCost = (projId: string) => {
    return transactions
      .filter((t) => t.project_id === projId && t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !newProjectName.trim()) return;
    const proj = MockStore.addProject({
      name: newProjectName.trim(),
      emoji: newEmoji || "🚀",
      color: "#3b82f6",
      is_active: true,
      is_archived: false,
    });
    setNewProjectName("");
    setIsCreateOpen(false);
    window.location.reload();
  };

  const handleArchiveProject = (projId: string) => {
    if (isViewer) return;
    MockStore.archiveProject(projId);
    const updatedProj = MockStore.getProjects(currentOrgId, true).find((p) => p.id === projId);
    if (updatedProj) pushProjectToSupabase(updatedProj);
    window.location.reload();
  };

  const handleRestoreProject = (projId: string) => {
    if (isViewer) return;
    MockStore.restoreProject(projId);
    const updatedProj = MockStore.getProjects(currentOrgId, true).find((p) => p.id === projId);
    if (updatedProj) pushProjectToSupabase(updatedProj);
    window.location.reload();
  };

  const handleConfirmPermanentDelete = async () => {
    if (isViewer || !deletingProject) return;
    await deleteProjectFromSupabase(deletingProject.id);
    MockStore.deleteProject(deletingProject.id);
    setDeletingProject(null);
    window.location.reload();
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Product Ventures
          </h2>
          <p className="text-xs text-muted-foreground">Track financial burn, tasks, and notes by product</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold border transition-all ${
              showArchived ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" : "bg-surface-muted text-muted-foreground border-border"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{showArchived ? "Showing Archived" : "Show Archived"}</span>
          </button>

          <button
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
          >
            <Plus className="h-4 w-4" /> New Project
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {projects.map((p) => {
          const totalSpent = calculateProjectCost(p.id);
          const tasks = MockStore.getTasks(undefined, p.id);
          const notes = MockStore.getNotes(undefined, p.id);

          return (
            <div
              key={p.id}
              className={`glass-card relative rounded-2xl p-5 border transition-all space-y-4 ${
                p.is_archived ? "border-amber-500/30 opacity-75" : "border-border hover:border-primary/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <Link href={`/projects/${p.id}`} className="flex items-center gap-3 group flex-1">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl shadow shrink-0"
                    style={{ backgroundColor: `${p.color}20`, borderColor: `${p.color}40` }}
                  >
                    {p.emoji}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                      {p.name}
                      {p.is_archived && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-600 dark:text-amber-400">
                          Archived
                        </span>
                      )}
                    </h3>
                    <div className="text-xs text-muted-foreground">
                      {tasks.length} Tasks • {notes.length} Notes
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveMenuId(activeMenuId === p.id ? null : p.id)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {activeMenuId === p.id && (
                    <div className="absolute right-4 top-12 z-30 w-44 rounded-xl bg-surface border border-border shadow-2xl p-1 text-xs space-y-0.5 animate-fade-in">
                      {p.is_archived ? (
                        <button
                          onClick={() => {
                            setActiveMenuId(null);
                            handleRestoreProject(p.id);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Restore Project
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setActiveMenuId(null);
                            handleArchiveProject(p.id);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                        >
                          <Archive className="h-3.5 w-3.5" /> Archive Project
                        </button>
                      )}

                      <button
                        onClick={() => {
                          setActiveMenuId(null);
                          setDeletingProject(p);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Permanent Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                <span className="text-muted-foreground font-medium">Total Product Burn</span>
                <span className="font-extrabold text-foreground font-numeric text-sm">
                  {formatCurrency(totalSpent, currentOrg?.currency || "INR")}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Project Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-card w-full max-w-sm rounded-2xl border p-5 shadow-2xl">
            <h3 className="text-base font-bold text-foreground">Create New Venture Project</h3>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Project Name</label>
                <input
                  type="text"
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. SpendX Pro"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Project Emoji Icon</label>
                <input
                  type="text"
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  placeholder="e.g. 💳"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="flex-1 rounded-xl bg-surface-muted py-2 text-xs font-semibold text-muted-foreground border border-border"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-primary py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Dialog with Typed Project Name */}
      <ConfirmDialog
        isOpen={deletingProject !== null}
        title="Permanently Delete Project?"
        description={
          deletingProject ? (
            <div>
              <p className="font-bold text-foreground">{deletingProject.emoji} {deletingProject.name}</p>
              <p className="mt-1 text-rose-600 dark:text-rose-400">
                Permanently deleting this project will remove all associated tasks, notes, and attachments. Historical financial records will be unlinked.
              </p>
            </div>
          ) : ""
        }
        confirmLabel="Permanent Delete"
        variant="destructive"
        requireMatchText={deletingProject?.name}
        onConfirm={handleConfirmPermanentDelete}
        onClose={() => setDeletingProject(null)}
      />
    </div>
  );
}
