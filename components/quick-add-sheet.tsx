"use client";

import { useState, useRef, useEffect } from "react";
import { Transaction, TransactionType, Project } from "@/types";
import { getCurrencySymbol } from "@/lib/utils";
import { useOrg } from "@/components/org-context";
import {
  useCreateTransaction,
  useUpdateTransaction,
  useOrgMembers,
  useProjects,
  useCurrentUser,
} from "@/features/shared/hooks/use-org-data";
import { X, DollarSign, ArrowUpRight, TrendingDown, RefreshCw, Check } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface QuickAddSheetProps {
  isOpen: boolean;
  onClose: () => void;
  transactionToEdit?: Transaction | null;
  onSaved?: () => void;
}

export function QuickAddSheet({ isOpen, onClose, transactionToEdit, onSaved }: QuickAddSheetProps) {
  const amountInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { currentOrg } = useOrg();
  const { data: members = [] } = useOrgMembers();
  const { data: projects = [] } = useProjects();
  const { data: current } = useCurrentUser();
  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();

  const currentProfile = current?.profile ?? null;

  const payerOptions =
    members.length > 0
      ? members.map((m) => ({ id: m.user_id, name: m.user_name || (m.user_email ? m.user_email.split("@")[0] : "Team Member") }))
      : currentProfile
        ? [{ id: currentProfile.id, name: currentProfile.name }]
        : [];

  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState<string>("");
  const [category, setCategory] = useState<string>("Cloud Infrastructure");
  const [description, setDescription] = useState<string>("");
  const [paidBy, setPaidBy] = useState<string>(payerOptions[0]?.id || "");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id || "");
  const [enableSplit, setEnableSplit] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState("");

  const orgCurrency = currentOrg?.currency || "INR";
  const currencySymbol = getCurrencySymbol(orgCurrency);

  const [seedKey, setSeedKey] = useState<string | null>(null);
  const seedFor = transactionToEdit?.id ?? (isOpen ? "__new__" : null);

  // Seed the form when the dialog opens or the edit target changes. State is
  // adjusted during render (React-documented pattern) rather than in an effect.
  if (isOpen && seedFor !== seedKey) {
    setSeedKey(seedFor);
    if (transactionToEdit) {
      setType(transactionToEdit.type);
      setAmount(transactionToEdit.amount.toString());
      setCategory(transactionToEdit.category);
      setDescription(transactionToEdit.description || "");
      setPaidBy(transactionToEdit.paid_by);
      setProjectId(transactionToEdit.project_id || "");
      setEnableSplit(transactionToEdit.splits && transactionToEdit.splits.length > 0);
    } else {
      setType("expense");
      setAmount("");
      setCategory("Cloud Infrastructure");
      setDescription("");
      setPaidBy(payerOptions[0]?.id || "");
      setProjectId(projects[0]?.id || "");
      setEnableSplit(true);
    }
    setErrorMessage("");
  }

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => amountInputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useFocusTrap(isOpen, panelRef);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) return;

    setIsSaving(true);
    setErrorMessage("");

    const splitProfiles = enableSplit ? payerOptions : payerOptions.filter((p: any) => p.id === paidBy);
    const splitAmount = enableSplit ? parsedAmount / (payerOptions.length || 1) : parsedAmount;

    const splits = splitProfiles.map((p: any) => ({
      profile_id: p.id,
      amount: splitAmount,
      is_settled: p.id === paidBy,
    }));

    try {
      if (transactionToEdit) {
        await updateTransaction.mutateAsync({
          txId: transactionToEdit.id,
          input: {
            type,
            amount: parsedAmount,
            category,
            description: description || null,
            paid_by: paidBy,
            project_id: projectId || null,
            splits,
          },
        });
      } else {
        await createTransaction.mutateAsync({
          type,
          amount: parsedAmount,
          currency: currentOrg?.currency || "INR",
          category,
          description: description || null,
          paid_by: paidBy,
          project_id: projectId || null,
          payment_method: "card",
          transaction_date: new Date().toISOString(),
          splits,
        });
      }

      setAmount("");
      setDescription("");
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save transaction.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center p-0 sm:p-4 animate-fade-in" suppressHydrationWarning>
      <div ref={panelRef} className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-border p-6 shadow-2xl space-y-4 max-h-[100dvh] sm:max-h-[92vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label={transactionToEdit ? "Edit transaction" : "Log transaction"}>
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-rose-600 dark:text-rose-400" /> {transactionToEdit ? "Edit Transaction" : "Log Transaction"}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Transaction Type Selector */}
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
          {[
            { id: "expense", label: "Expense", icon: TrendingDown, color: "text-rose-600 dark:text-rose-400" },
            { id: "income", label: "Income", icon: ArrowUpRight, color: "text-emerald-600 dark:text-emerald-400" },
            { id: "funding", label: "Funding", icon: DollarSign, color: "text-primary" },
            { id: "transfer", label: "Transfer", icon: RefreshCw, color: "text-sky-600 dark:text-sky-400" },
          ].map((t) => {
            const Icon = t.icon;
            const isActive = type === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id as TransactionType)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                  isActive
                    ? "bg-surface text-foreground shadow border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className={`h-4 w-4 ${t.color}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Dominant Amount Input */}
          <div className="rounded-2xl bg-surface-muted p-4 border border-border text-center space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Amount ({currencySymbol} {orgCurrency.toUpperCase()})</label>
            <div className="flex items-center justify-center gap-1">
              <span className="text-3xl font-extrabold text-muted-foreground">{currencySymbol}</span>
              <input
                ref={amountInputRef}
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-48 bg-transparent text-center text-4xl font-extrabold text-foreground placeholder-muted-foreground focus:outline-none font-numeric"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                <option value="Software Subscriptions">Software Subscriptions</option>
                <option value="Legal & Advisory">Legal & Advisory</option>
                <option value="Marketing & Ads">Marketing & Ads</option>
                <option value="Angel Investment">Angel Investment</option>
                <option value="SaaS Subscriptions">SaaS Subscriptions</option>
                <option value="Other Operating Expense">Other Operating Expense</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Paid By</label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {payerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    👤 {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Project Association</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">None (General Org Expense)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.emoji} {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground">Vendor / Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. AWS & Vercel billing"
              className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>

          {/* Equal Split Toggle */}
          {type === "expense" && (
            <div className="flex items-center justify-between rounded-xl bg-surface-muted p-3 border border-border">
              <div>
                <div className="text-xs font-bold text-foreground">Split Equally Across Co-founders</div>
                <div className="text-[11px] text-muted-foreground">Calculates net pairwise debt matrix</div>
              </div>
              <input
                type="checkbox"
                checked={enableSplit}
                onChange={(e) => setEnableSplit(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 py-3.5 text-xs font-bold text-white shadow-lg shadow-rose-500/30 hover:opacity-95 transition-all disabled:opacity-50"
          >
            <Check className="h-4 w-4 stroke-[3]" /> {transactionToEdit ? "Update Transaction" : "Save Transaction"}
          </button>
        </form>
      </div>
    </div>
  );
}
