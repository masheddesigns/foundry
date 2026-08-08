"use client";

import { useEffect, useState } from "react";
import { Command } from "cmdk";
import { Search, CreditCard, Folder, Users, Plus, X } from "lucide-react";
import { MockStore } from "@/lib/mock-store";
import { Transaction, Project, Profile } from "@/types";
import { formatCurrency } from "@/lib/utils";

interface CommandMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenQuickAdd: () => void;
}

export function CommandMenu({ isOpen, onClose, onOpenQuickAdd }: CommandMenuProps) {
  const [search, setSearch] = useState("");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);

  useEffect(() => {
    if (isOpen) {
      setTransactions(MockStore.getTransactions());
      setProjects(MockStore.getProjects());
      setProfiles(MockStore.getProfiles());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="glass-card w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
        <Command label="Global Command Menu" className="w-full">
          <div className="flex items-center border-b border-white/10 px-4 py-3">
            <Search className="mr-3 h-4 w-4 shrink-0 text-slate-400" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="Search transactions, projects, team..."
              className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
              autoFocus
            />
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-slate-400">
              No matching records found.
            </Command.Empty>

            {/* Quick Actions */}
            <Command.Group heading="Quick Actions" className="px-2 py-1 text-[11px] font-semibold text-slate-400">
              <Command.Item
                onSelect={() => {
                  onClose();
                  onOpenQuickAdd();
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-blue-400 hover:bg-blue-500/10"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Transaction</span>
              </Command.Item>
            </Command.Group>

            {/* Projects */}
            {projects.length > 0 && (
              <Command.Group heading="Projects" className="px-2 py-1 text-[11px] font-semibold text-slate-400">
                {projects.map((p) => (
                  <Command.Item
                    key={p.id}
                    onSelect={() => {
                      onClose();
                      window.location.href = "/projects";
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
                  >
                    <div className="flex items-center gap-2.5">
                      <span>{p.emoji}</span>
                      <span>{p.name}</span>
                    </div>
                    <Folder className="h-3.5 w-3.5 text-slate-400" />
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* Transactions */}
            {transactions.length > 0 && (
              <Command.Group heading="Recent Transactions" className="px-2 py-1 text-[11px] font-semibold text-slate-400">
                {transactions.slice(0, 5).map((t) => (
                  <Command.Item
                    key={t.id}
                    onSelect={() => {
                      onClose();
                      window.location.href = "/transactions";
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
                  >
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="h-4 w-4 text-slate-400" />
                      <div>
                        <div className="font-medium text-white">{t.description || t.category}</div>
                        <div className="text-[11px] text-slate-400">{t.type.toUpperCase()} • {t.category}</div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-200">
                      {formatCurrency(t.amount)}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {/* Team */}
            {profiles.length > 0 && (
              <Command.Group heading="Team Members" className="px-2 py-1 text-[11px] font-semibold text-slate-400">
                {profiles.map((pr) => (
                  <Command.Item
                    key={pr.id}
                    onSelect={() => {
                      onClose();
                      window.location.href = "/settings";
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="h-4 w-4 text-slate-400" />
                      <span>{pr.name}</span>
                    </div>
                    <span className="text-xs text-slate-400">{pr.email}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
