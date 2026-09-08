"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Transaction, OrganizationMember, Settlement, Profile, Project } from "@/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useReverseSettlement, membersToProfiles } from "@/features/shared/hooks/use-org-data";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useMounted } from "@/hooks/use-mounted";
import { X, Calendar, User, DollarSign, Tag, Clock, RotateCcw, AlertTriangle, Edit3, Trash2, CheckCircle2, ShieldAlert } from "lucide-react";

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  isOpen: boolean;
  onClose: () => void;
  members: OrganizationMember[];
  settlements: Settlement[];
  projects: Project[];
  currency: string;
  currentUserId: string;
  isViewer?: boolean;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
}

export function TransactionDetailModal({
  transaction,
  isOpen,
  onClose,
  members,
  settlements,
  projects,
  currency,
  currentUserId,
  isViewer = false,
  onEdit,
  onDelete,
}: TransactionDetailModalProps) {
  const reverseSettlement = useReverseSettlement();
  const [reversingSettlement, setReversingSettlement] = useState<Settlement | null>(null);
  const [reversalNote, setReversalNote] = useState("");
  const [isReversing, setIsReversing] = useState(false);
  const [reversalError, setReversalError] = useState("");
  const mounted = useMounted();

  if (!isOpen || !transaction || !mounted) return null;

  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const payerMember = memberById.get(transaction.paid_by);
  const payerName = payerMember?.user_name || "Co-founder";

  // Filter settlements for this transaction
  const txSettlements = settlements.filter((s) => s.transaction_id === transaction.id);

  const handleReverseConfirm = async () => {
    if (!reversingSettlement) return;
    setIsReversing(true);
    setReversalError("");
    try {
      await reverseSettlement.mutateAsync({
        settlementId: reversingSettlement.id,
        note: reversalNote.trim() || "Reversed via transaction details UI",
      });
      setReversingSettlement(null);
      setReversalNote("");
    } catch (err) {
      setReversalError(err instanceof Error ? err.message : "Failed to reverse settlement.");
    } finally {
      setIsReversing(false);
    }
  };

  return createPortal(
    <>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-border shadow-2xl flex flex-col max-h-[90dvh] sm:max-h-[85vh] overflow-hidden cursor-default"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-4 shrink-0 bg-surface/90 backdrop-blur-md">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-foreground truncate">
                  {transaction.description || transaction.category}
                </span>
                <span className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  transaction.scope === "personal"
                    ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                    : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                }`}>
                  {transaction.scope === "personal" ? "🔒 Personal" : "🌐 Project Shared"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">{formatDate(transaction.transaction_date)}</p>
            </div>
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
            {/* Amount Banner */}
            <div className="rounded-2xl bg-surface-muted p-4 border border-border text-center space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Transaction Total</div>
              <div className={`text-3xl font-extrabold font-numeric ${
                transaction.type === "expense" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
              }`}>
                {transaction.type === "expense" ? "-" : "+"}{formatCurrency(transaction.amount, currency)}
              </div>
              <div className="text-xs text-muted-foreground">
                Paid by <span className="font-bold text-foreground">{payerName}</span>
              </div>
            </div>

            {/* Your Financial Impact Breakdown Card */}
            {(() => {
              const isPaidByYou = transaction.paid_by === currentUserId;
              const yourSplit = transaction.splits?.find((s) => s.profile_id === currentUserId);
              const yourShare = yourSplit ? yourSplit.amount : (isPaidByYou && (!transaction.splits || transaction.splits.length <= 1) ? transaction.amount : 0);
              const othersTotalShare = (transaction.splits || []).filter((s) => s.profile_id !== transaction.paid_by).reduce((sum, s) => sum + s.amount, 0);

              return (
                <div className="rounded-2xl bg-surface p-4 border border-border space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>Your Financial Impact</span>
                    <span className="text-primary font-bold">{isPaidByYou ? "You Paid This" : `Paid by ${payerName}`}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 font-numeric">
                    <div className="rounded-xl bg-surface-muted p-2.5 text-center">
                      <span className="text-[10px] text-muted-foreground block font-medium">You Paid</span>
                      <span className="font-extrabold text-foreground text-sm">{formatCurrency(isPaidByYou ? transaction.amount : 0, currency)}</span>
                    </div>
                    <div className="rounded-xl bg-surface-muted p-2.5 text-center">
                      <span className="text-[10px] text-muted-foreground block font-medium">Your Share</span>
                      <span className="font-extrabold text-foreground text-sm">{formatCurrency(yourShare, currency)}</span>
                    </div>
                    <div className="rounded-xl bg-surface-muted p-2.5 text-center">
                      <span className="text-[10px] text-muted-foreground block font-medium">
                        {isPaidByYou ? (othersTotalShare > 0 ? "Owed to You" : "Net Cost") : "You Owe"}
                      </span>
                      <span className={`font-extrabold text-sm ${isPaidByYou ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                        {isPaidByYou ? formatCurrency(othersTotalShare, currency) : formatCurrency(yourShare, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Transaction Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-surface p-3 border border-border space-y-1">
                <div className="text-muted-foreground font-medium flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-primary" /> Category
                </div>
                <div className="font-bold text-foreground capitalize">{transaction.category}</div>
              </div>
              <div className="rounded-xl bg-surface p-3 border border-border space-y-1">
                <div className="text-muted-foreground font-medium flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-amber-500" /> Split Mode
                </div>
                <div className="font-bold text-foreground capitalize">{transaction.split_mode || "Equal"}</div>
              </div>
            </div>

            {/* Participants Breakdown */}
            {transaction.splits && transaction.splits.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Split Breakdown ({transaction.splits.length})
                </h4>
                {transaction.project_id && (
                  <div className="text-[10px] text-muted-foreground font-medium mb-1">
                    Project: {projects.find((p) => p.id === transaction.project_id)?.name || "General"}
                  </div>
                )}
                <div className="space-y-1.5">
                  {transaction.splits.map((s) => {
                    const member = memberById.get(s.profile_id);
                    const name = member?.user_name || s.profile_name || "Team Member";
                    const isPayer = s.profile_id === transaction.paid_by;
                    const paidAmount = s.settled_amount || (s.is_settled ? s.amount : 0);
                    const remainingAmount = Math.max(0, s.amount - paidAmount);
                    const projectName = transaction.project_id ? projects.find((p) => p.id === transaction.project_id)?.name : null;

                    return (
                      <div
                        key={s.id || s.profile_id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface p-3 border border-border text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-7 w-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                            {name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-foreground truncate flex items-center gap-1.5">
                              {name}
                              {isPayer && (
                                <span className="rounded bg-rose-500/10 px-1.5 py-0.2 text-[9px] font-extrabold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                  Payer
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-numeric">
                              Share: {formatCurrency(s.amount, currency)}
                              {projectName && <span className="ml-1">· {projectName}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 font-numeric">
                          {isPayer ? (
                            <span className="text-xs text-muted-foreground font-semibold">Own share</span>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="text-xs font-extrabold text-foreground">
                                {paidAmount > 0 ? (
                                  <span className="text-emerald-600 dark:text-emerald-400">{formatCurrency(paidAmount, currency)} paid</span>
                                ) : (
                                  <span className="text-muted-foreground">₹0 paid</span>
                                )}
                              </div>
                              <div className="text-[10px] font-bold">
                                {remainingAmount > 0 ? (
                                  <span className="text-amber-600 dark:text-amber-400">{formatCurrency(remainingAmount, currency)} remaining</span>
                                ) : (
                                  <span className="text-emerald-600 dark:text-emerald-400">Settled</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Settlement Audit History */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Settlement History ({txSettlements.length})
              </h4>
              {txSettlements.length === 0 ? (
                <div className="rounded-xl bg-surface p-4 text-center text-xs text-muted-foreground border border-border">
                  No payments recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {txSettlements.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-xl bg-surface p-3 border border-border text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-foreground truncate">
                          {formatDate(st.marked_at)} · {st.payer_name || "Payer"} → {st.payee_name || "Payee"}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-numeric">
                          {formatCurrency(st.amount, currency)} • via {st.method.toUpperCase()}
                        </div>
                        {st.reversal_note && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400 font-medium italic">
                            Reason: {st.reversal_note}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <div>
                          {st.reversed_at ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                              Reversed
                            </span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                Confirmed
                              </span>
                              {!isViewer && (
                                <button
                                  type="button"
                                  onClick={() => setReversingSettlement(st)}
                                  className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
                                >
                                  <RotateCcw className="h-3 w-3" /> Reverse
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          {!isViewer && (
            <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onDelete) onDelete(transaction);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onEdit) onEdit(transaction);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit Transaction
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Settlement Reversal Confirmation Dialog */}
      <ConfirmDialog
        isOpen={reversingSettlement !== null}
        title="Reverse this settlement?"
        description={
          reversingSettlement ? (
            <div className="space-y-3">
              <p className="text-xs text-foreground">
                This will restore <span className="font-extrabold font-numeric">{formatCurrency(reversingSettlement.amount, currency)}</span> to the outstanding balance between <span className="font-bold">{reversingSettlement.payer_name || "payer"}</span> and <span className="font-bold">{reversingSettlement.payee_name || "payee"}</span>.
              </p>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Why are you reversing this payment? (Optional)</label>
                <input
                  type="text"
                  value={reversalNote}
                  onChange={(e) => setReversalNote(e.target.value)}
                  placeholder="e.g. Duplicate payment, bank bounce"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              {reversalError && (
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {reversalError}
                </div>
              )}
            </div>
          ) : ""
        }
        confirmLabel={isReversing ? "Reversing…" : "Confirm Reversal"}
        variant="destructive"
        isLoading={isReversing}
        onConfirm={handleReverseConfirm}
        onClose={() => setReversingSettlement(null)}
      />
    </>,
    document.body
  );
}
