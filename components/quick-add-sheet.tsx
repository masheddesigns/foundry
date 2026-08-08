"use client";

import { useState } from "react";
import { X, Upload, DollarSign, ArrowDownRight, ChevronDown } from "lucide-react";
import { useTransactions } from "@/features/transactions/hooks/use-transactions";
import { useProjects } from "@/features/projects/hooks/use-projects";
import { MockStore } from "@/lib/mock-store";
import { TransactionType, Profile, TransactionSplit } from "@/types";

interface QuickAddSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function QuickAddSheet({ isOpen, onClose }: QuickAddSheetProps) {
  const { addTransaction } = useTransactions();
  const { projects } = useProjects();
  const profiles: Profile[] = MockStore.getProfiles();

  // Primary action default is always EXPENSE
  const [type, setType] = useState<TransactionType>("expense");
  const [showOtherTypes, setShowOtherTypes] = useState<boolean>(false);

  const [amount, setAmount] = useState<string>("");
  const [category, setCategory] = useState<string>("Software");
  const [paidBy, setPaidBy] = useState<string>(profiles[0]?.id || "");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id || "");
  const [description, setDescription] = useState<string>("");
  const [isSplitEnabled, setIsSplitEnabled] = useState<boolean>(false);
  const [splits, setSplits] = useState<TransactionSplit[]>([]);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  if (!isOpen) return null;

  // Toggle equal split calculation among team
  const handleToggleSplit = (enabled: boolean) => {
    setIsSplitEnabled(enabled);
    if (enabled && amount && parseFloat(amount) > 0) {
      const numVal = parseFloat(amount);
      const perPerson = Math.round((numVal / profiles.length) * 100) / 100;
      setSplits(
        profiles.map((p) => ({
          profile_id: p.id,
          profile_name: p.name,
          amount: perPerson,
          is_settled: p.id === paidBy,
        }))
      );
    } else {
      setSplits([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) return;

    setIsSaving(true);
    try {
      const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

      await addTransaction({
        type,
        amount: parseFloat(amount),
        currency: "USD",
        project_id: projectId || null,
        category: category || "General",
        paid_by: paidBy,
        description: description || null,
        splits: type === "expense" && isSplitEnabled ? splits : [],
        payment_method: "card",
        receipt: receiptUrl || null,
        sync_state: isOnline ? "synced" : "offline",
        transaction_date: new Date().toISOString(),
        created_by: paidBy,
      });

      // Reset & Close
      setAmount("");
      setDescription("");
      setIsSplitEnabled(false);
      setReceiptUrl("");
      setType("expense");
      setShowOtherTypes(false);
      onClose();
    } catch (err) {
      console.error("Failed to add transaction", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in">
      <div className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-white/15 p-6 shadow-2xl animate-slide-up max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
                <ArrowDownRight className="h-4 w-4 stroke-[2.5]" />
              </span>
              Log Expense
            </h2>
            <p className="text-xs text-slate-400">Primary founder entry (&lt;3 seconds)</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Primary Expense Badge & Type Selector Toggle */}
          <div className="flex items-center justify-between rounded-xl bg-slate-900/90 p-1.5 border border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setType("expense")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  type === "expense"
                    ? "bg-rose-500 text-white shadow-md shadow-rose-500/25"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                💸 Add Expense
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowOtherTypes(!showOtherTypes)}
              className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-blue-400 transition-colors px-2 py-1"
            >
              <span>{type !== "expense" ? `Type: ${type.toUpperCase()}` : "Income / Funding?"}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showOtherTypes ? "rotate-180" : ""}`} />
            </button>
          </div>

          {/* Secondary Type Selector Dropdown */}
          {showOtherTypes && (
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950 p-1.5 border border-white/10 animate-fade-in">
              {(["income", "funding", "transfer"] as TransactionType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setShowOtherTypes(false);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition-all ${
                    type === t
                      ? "bg-blue-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* 1. AMOUNT INPUT (Giant, auto-focused) */}
          <div>
            <label className="text-xs font-semibold text-slate-400">Amount</label>
            <div className="relative mt-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-2xl font-extrabold text-rose-400">
                $
              </span>
              <input
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (isSplitEnabled) handleToggleSplit(true);
                }}
                placeholder="0.00"
                className="w-full rounded-2xl bg-slate-950/90 border border-white/15 py-3.5 pl-10 pr-4 text-3xl font-black text-white placeholder-slate-600 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500 font-mono"
                autoFocus
              />
            </div>
          </div>

          {/* 2. CATEGORY & PAID BY */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Software">Software & Cloud</option>
                <option value="Marketing">Marketing & Ads</option>
                <option value="Payroll">Contractors / Payroll</option>
                <option value="Legal">Legal & Admin</option>
                <option value="Travel">Travel & Meals</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400">Paid By</label>
              <select
                value={paidBy}
                onChange={(e) => {
                  setPaidBy(e.target.value);
                  if (isSplitEnabled) handleToggleSplit(true);
                }}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {profiles.map((pr) => (
                  <option key={pr.id} value={pr.id} className="bg-slate-900 text-white">
                    👤 {pr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. PROJECT & DESCRIPTION */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-400">Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400">Note / Vendor</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Server bill"
                className="mt-1 w-full rounded-xl bg-slate-950/80 border border-white/10 p-2.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 4. SPLIT TOGGLE (Expense specific) */}
          {type === "expense" && (
            <div className="rounded-xl bg-slate-900/60 p-3 border border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Split expense equal?</span>
                <button
                  type="button"
                  onClick={() => handleToggleSplit(!isSplitEnabled)}
                  className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    isSplitEnabled ? "bg-rose-500 justify-end" : "bg-slate-800 justify-start"
                  }`}
                >
                  <span className="h-4 w-4 rounded-full bg-white shadow-md" />
                </button>
              </div>

              {isSplitEnabled && (
                <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2.5">
                  <div className="text-[11px] text-slate-400">Equal Split Breakdown:</div>
                  {splits.map((s, idx) => (
                    <div key={s.profile_id} className="flex items-center justify-between text-xs text-slate-200">
                      <span>{s.profile_name || profiles[idx]?.name}</span>
                      <span className="font-mono font-semibold text-rose-400">
                        ${s.amount} {s.profile_id === paidBy ? "(Payer)" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. RECEIPT ATTACHMENT */}
          <div className="rounded-xl border border-dashed border-white/20 p-2.5 text-center transition-colors hover:border-rose-500/50">
            <label className="cursor-pointer flex items-center justify-center gap-2">
              <Upload className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-xs text-slate-300">
                {receiptUrl ? "Receipt attached!" : "Attach receipt (optional)"}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setReceiptUrl("https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80");
                  }
                }}
              />
            </label>
          </div>

          {/* SUBMIT BUTTON */}
          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/30 transition-transform active:scale-[0.98]"
          >
            {isSaving ? "Saving Expense..." : "Save Expense (<3s)"}
          </button>
        </form>
      </div>
    </div>
  );
}
