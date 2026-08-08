"use client";

import { useState } from "react";
import { useProjects } from "@/features/projects/hooks/use-projects";
import { useTransactions } from "@/features/transactions/hooks/use-transactions";
import { formatCurrency } from "@/lib/utils";
import { FolderPlus, Layers, Plus, X } from "lucide-react";

export default function ProjectsPage() {
  const { projects, addProject } = useProjects();
  const { transactions } = useTransactions();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🚀");
  const [color, setColor] = useState("#3b82f6");

  // Calculate metrics per project
  const projectMetrics = projects.map((p) => {
    let income = 0;
    let expense = 0;
    let funding = 0;

    transactions.forEach((t) => {
      if (t.project_id === p.id) {
        if (t.type === "income") income += t.amount;
        if (t.type === "expense") expense += t.amount;
        if (t.type === "funding") funding += t.amount;
      }
    });

    const netBalance = funding + income - expense;
    return {
      ...p,
      income,
      expense,
      funding,
      netBalance,
    };
  });

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await addProject({
      name: name.trim(),
      emoji,
      color,
      is_active: true,
    });
    setName("");
    setIsAddOpen(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-400" /> Projects & Venture Cost Center
          </h2>
          <p className="text-xs text-slate-400">Track balance, expenses, and burn across products</p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 transition-all"
        >
          <Plus className="h-4 w-4" /> Add Project
        </button>
      </div>

      {/* Project Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {projectMetrics.map((p) => (
          <div
            key={p.id}
            className="glass-card glass-card-hover rounded-2xl p-5 border border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-xl shadow-md"
                  style={{ backgroundColor: `${p.color}20`, borderColor: `${p.color}40` }}
                >
                  {p.emoji}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{p.name}</h3>
                  <span className="text-[11px] font-semibold text-emerald-400">
                    Net Balance: {formatCurrency(p.netBalance)}
                  </span>
                </div>
              </div>
            </div>

            {/* Metrics pills */}
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-900/60 p-3 text-center border border-white/5">
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Expense</div>
                <div className="text-xs font-bold text-rose-400 font-mono">
                  {formatCurrency(p.expense, "USD", true)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Funding</div>
                <div className="text-xs font-bold text-blue-400 font-mono">
                  {formatCurrency(p.funding, "USD", true)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-medium">Income</div>
                <div className="text-xs font-bold text-emerald-400 font-mono">
                  {formatCurrency(p.income, "USD", true)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Project Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-card w-full max-w-sm rounded-2xl border border-white/15 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-blue-400" /> New Project
              </h3>
              <button
                onClick={() => setIsAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400">Project Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Viper Riders"
                  className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-400">Emoji Icon</label>
                  <input
                    type="text"
                    value={emoji}
                    onChange={(e) => setEmoji(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-center text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-400">Accent Color</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl bg-slate-950/80 border border-white/10 p-1 cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/30 hover:bg-blue-500 transition-all"
              >
                Create Venture Project
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
