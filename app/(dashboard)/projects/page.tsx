"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/utils";
import { Project } from "@/types";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useOrg } from "@/components/org-context";
import {
  useProjects,
  useCreateProject,
  useArchiveProject,
  useRestoreProject,
  useDeleteProject,
  useTransactions,
  useOrgMembers,
  useCurrentUser,
  useAllNotes,
  useTasks,
} from "@/features/shared/hooks/use-org-data";
import { Layers, Plus, ChevronRight, Archive, RotateCcw, Trash2, MoreVertical, Edit3, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function ProjectsPage() {
  const { currentOrg } = useOrg();
  const [showArchived, setShowArchived] = useState(false);
  const { data: projects = [], isLoading: projectsLoading, isError: projectsError, refetch: refetchProjects } = useProjects(showArchived);
  const { data: transactions = [] } = useTransactions();
  const { data: allNotes = [] } = useAllNotes();
  const { data: allTasks = [] } = useTasks();
  const { data: members = [] } = useOrgMembers();
  const { data: current } = useCurrentUser();
  const createProject = useCreateProject();
  const archiveProject = useArchiveProject();
  const restoreProject = useRestoreProject();
  const deleteProject = useDeleteProject();

  const [newProjectName, setNewProjectName] = useState("");
  const [newEmoji, setNewEmoji] = useState("🚀");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const currentProfile = current?.profile ?? null;
  const currentMember = members.find(
    (m) =>
      m.user_id === currentProfile?.id ||
      (m.user_email && currentProfile?.email && m.user_email.toLowerCase() === currentProfile.email.toLowerCase())
  );
  const currentUserRole = currentMember?.role || "member";
  const isViewer = currentUserRole === "viewer";

  const notesByProject = new Map<string, number>();
  allNotes.forEach((n) => notesByProject.set(n.project_id, (notesByProject.get(n.project_id) || 0) + 1));
  const tasksByProject = new Map<string, number>();
  allTasks.forEach((t) => tasksByProject.set(t.project_id, (tasksByProject.get(t.project_id) || 0) + 1));

  const calculateProjectFinancials = (projId: string) => {
    const projTx = transactions.filter((t) => t.project_id === projId && (t.scope || "project") === "project");
    const revenue = projTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const funding = projTx.filter((t) => t.type === "funding").reduce((s, t) => s + t.amount, 0);
    const spent = projTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const netPosition = revenue + funding - spent;
    return { revenue, funding, spent, netPosition };
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || !newProjectName.trim()) return;
    setIsSaving(true);
    await createProject.mutateAsync({
      name: newProjectName.trim(),
      emoji: newEmoji || "🚀",
      color: "#3b82f6",
    });
    setNewProjectName("");
    setIsCreateOpen(false);
    setIsSaving(false);
  };

  const handleArchiveProject = (projId: string) => {
    if (isViewer) return;
    archiveProject.mutate(projId);
  };

  const handleRestoreProject = (projId: string) => {
    if (isViewer) return;
    restoreProject.mutate(projId);
  };

  const handleConfirmPermanentDelete = async () => {
    if (isViewer || !deletingProject) return;
    await deleteProject.mutateAsync(deletingProject.id);
    setDeletingProject(null);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Projects
          </h2>
          <p className="text-xs text-muted-foreground">Scoped containers for tasks, notes, events, and project finances</p>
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
      {projectsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass-card rounded-2xl p-5 border border-border h-36 animate-pulse" />
          ))}
        </div>
      ) : projectsError ? (
        <div className="glass-card rounded-2xl p-10 border border-border text-center space-y-3">
          <div className="text-xs text-muted-foreground">Couldn&apos;t load projects.</div>
          <button
            onClick={() => refetchProjects()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface transition-all"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 border border-border text-center space-y-3">
          <Layers className="mx-auto h-8 w-8 text-primary" />
          <div>
            <div className="text-sm font-bold text-foreground">No projects yet</div>
            <div className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Create your first project to organize tasks, notes, events, and track product-level revenue and expenses.
            </div>
          </div>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
          >
            <Plus className="h-4 w-4" /> Create First Project
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {projects.map((p) => {
          const { revenue, funding, spent, netPosition } = calculateProjectFinancials(p.id);
          const taskCount = tasksByProject.get(p.id) || 0;
          const noteCount = notesByProject.get(p.id) || 0;

          return (
            <div
              key={p.id}
              className={`glass-card relative rounded-2xl p-5 border transition-all space-y-4 ${
                p.is_archived ? "border-amber-500/30 opacity-75" : "border-border hover:border-primary/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <Link href={`/projects/${p.id}`} className="flex items-center gap-3 group flex-1 min-w-0">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl shadow shrink-0"
                    style={{ backgroundColor: `${p.color}20`, borderColor: `${p.color}40` }}
                  >
                    {p.emoji}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                      <span className="truncate">{p.name}</span>
                      {p.is_archived && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-600 dark:text-amber-400 shrink-0">
                          Archived
                        </span>
                      )}
                    </h3>
                    <div className="text-xs text-muted-foreground">
                      {taskCount} Tasks • {noteCount} Notes
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveMenuId(activeMenuId === p.id ? null : p.id)}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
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

              {/* Financial Position Breakdown: Spent, Funding, Revenue, Net Position */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border text-xs">
                <div>
                  <span className="text-muted-foreground text-[10px] block font-medium">Spent</span>
                  <span className="font-extrabold text-rose-600 dark:text-rose-400 font-numeric text-xs">
                    {formatCurrency(spent, currentOrg?.currency || "INR")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] block font-medium">Funding</span>
                  <span className="font-extrabold text-purple-600 dark:text-purple-400 font-numeric text-xs">
                    {formatCurrency(funding, currentOrg?.currency || "INR")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] block font-medium">Revenue</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 font-numeric text-xs">
                    {formatCurrency(revenue, currentOrg?.currency || "INR")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] block font-medium">Net Position</span>
                  <span className={`font-extrabold font-numeric text-xs ${netPosition >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                    {netPosition >= 0 ? "+" : ""}{formatCurrency(netPosition, currentOrg?.currency || "INR")}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Create Project Modal */}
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
            <div>
              <h3 className="text-base font-bold text-foreground">Create New Project</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                A project acts as a container for your tasks, notes, events, and finances.
              </p>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Project Name</label>
                <input
                  type="text"
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. Client Website or Mobile App"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-sm sm:text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1 block">Project Icon</label>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mb-1.5 no-scrollbar">
                  {["🚀", "💻", "💳", "🎨", "📱", "🛒", "⚡", "📦"].map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setNewEmoji(e)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm border transition-all shrink-0 ${
                        newEmoji === e ? "bg-primary/20 border-primary" : "bg-surface-muted border-border hover:bg-surface"
                      }`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  placeholder="Or type custom emoji..."
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-sm sm:text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !newProjectName.trim()}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all disabled:opacity-50"
                >
                  {isSaving ? "Creating..." : "Create Project"}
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
