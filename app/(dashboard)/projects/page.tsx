"use client";

import { useState } from "react";
import { MockStore } from "@/lib/mock-store";
import { formatCurrency } from "@/lib/utils";
import { Project, Transaction } from "@/types";
import { Layers, Plus, ChevronRight, FolderCheck } from "lucide-react";
import Link from "next/link";

export default function ProjectsPage() {
  const projects: Project[] = MockStore.getProjects();
  const transactions: Transaction[] = MockStore.getTransactions();

  const [newProjectName, setNewProjectName] = useState("");
  const [newEmoji, setNewEmoji] = useState("🚀");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const calculateProjectCost = (projId: string) => {
    return transactions
      .filter((t) => t.project_id === projId && t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    MockStore.addProject({
      name: newProjectName.trim(),
      emoji: newEmoji || "🚀",
      color: "#3b82f6",
      is_active: true,
    });
    setNewProjectName("");
    setIsCreateOpen(false);
    window.location.reload();
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Product Ventures
          </h2>
          <p className="text-xs text-muted-foreground">Track financial burn, tasks, and notes by product</p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
        >
          <Plus className="h-4 w-4" /> New Project
        </button>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {projects.map((p) => {
          const totalSpent = calculateProjectCost(p.id);
          const tasks = MockStore.getTasks(undefined, p.id);
          const notes = MockStore.getNotes(undefined, p.id);

          return (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="glass-card group rounded-2xl p-5 border border-border hover:border-primary/50 transition-all space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl shadow"
                    style={{ backgroundColor: `${p.color}20`, borderColor: `${p.color}40` }}
                  >
                    {p.emoji}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                      {p.name}
                    </h3>
                    <div className="text-xs text-muted-foreground">
                      {tasks.length} Tasks • {notes.length} Notes
                    </div>
                  </div>
                </div>

                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                <span className="text-muted-foreground font-medium">Total Product Burn</span>
                <span className="font-extrabold text-foreground font-numeric text-sm">
                  {formatCurrency(totalSpent)}
                </span>
              </div>
            </Link>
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
    </div>
  );
}
