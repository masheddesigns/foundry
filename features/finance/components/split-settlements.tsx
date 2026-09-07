"use client";

import { useMemo, useState } from "react";
import { OrganizationMember, Settlement, Transaction, Project } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { useCreateSettlement, useSettleAll } from "@/features/shared/hooks/use-org-data";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Check, Copy, ExternalLink, Smartphone } from "lucide-react";

interface PendingAction {
  splitId: string;
  transactionId: string;
  payerUserId: string;
  payeeUserId: string;
  amount: number;
  direction: "pay" | "received";
  payeeName: string;
}

interface SplitSettlementsProps {
  transaction: Transaction;
  currentUserId: string;
  members: OrganizationMember[];
  settlements: Settlement[];
  projects: Project[];
  currency: string;
}

function buildUpiLink(upiId: string, name: string, amount: number, note: string, currency: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: name,
    am: amount.toFixed(2),
    cu: currency,
    tn: note,
  });
  return `upi://pay?${params.toString()}`;
}

export function SplitSettlements({ transaction, currentUserId, members, settlements, projects, currency }: SplitSettlementsProps) {
  const createSettlement = useCreateSettlement();
  const settleAllMutation = useSettleAll();
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [settleAllOpen, setSettleAllOpen] = useState(false);
  const [isSettlingAll, setIsSettlingAll] = useState(false);
  const [settleAllError, setSettleAllError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const memberById = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);

  const projectName = transaction.project_id ? projects.find((p) => p.id === transaction.project_id)?.name : null;

  const settledBySplit = useMemo(() => {
    const map = new Map<string, number>();
    settlements.forEach((s) => {
      if (s.status === "confirmed" && !s.reversed_at) {
        map.set(s.split_id, (map.get(s.split_id) || 0) + s.amount);
      }
    });
    return map;
  }, [settlements]);

  const payerMember = memberById.get(transaction.paid_by);

  const handleCopy = async (upiId: string, splitId: string) => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedId(splitId);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // clipboard unavailable — no-op
    }
  };

  const handleConfirm = async () => {
    if (!pendingAction) return;
    try {
      await createSettlement.mutateAsync({
        organization_id: transaction.organization_id,
        transaction_id: pendingAction.transactionId,
        split_id: pendingAction.splitId,
        payer_user_id: pendingAction.payerUserId,
        payee_user_id: pendingAction.payeeUserId,
        amount: pendingAction.amount,
        method: "upi",
      });
      setPendingAction(null);
    } catch (err) {
      console.error("Failed to record settlement:", err);
    }
  };

  if (!transaction.splits || transaction.splits.length === 0) return null;

  // Splits that still have an outstanding balance for this transaction.
  const outstandingSplits = transaction.splits
    .filter((split) => {
      const splitId = split.id ?? "";
      const settledAmount = settledBySplit.get(splitId) || 0;
      const outstanding = Math.max(0, (split.amount || 0) - settledAmount);
      return outstanding > 0 && split.is_settled !== true;
    })
    .map((split) => {
      const splitId = split.id ?? "";
      const settledAmount = settledBySplit.get(splitId) || 0;
      const outstanding = Math.max(0, (split.amount || 0) - settledAmount);
      const member = memberById.get(split.profile_id);
      return {
        splitId,
        profileId: split.profile_id,
        amount: outstanding,
        name: member?.user_name || split.profile_name || "Teammate",
      };
    });

  const isPayer = transaction.paid_by === currentUserId;
  // "Settle All" is eligible only when the current user is the payer and at
  // least two co-founders still owe money on this transaction.
  const canSettleAll = isPayer && outstandingSplits.length >= 2;

  const handleSettleAll = async () => {
    setIsSettlingAll(true);
    setSettleAllError("");
    try {
      await settleAllMutation.mutateAsync();
      setSettleAllOpen(false);
    } catch (err) {
      setSettleAllError(err instanceof Error ? err.message : "Failed to settle all splits.");
    } finally {
      setIsSettlingAll(false);
    }
  };

  return (
    <div className="mt-2 space-y-1 border-t border-border pt-2">
      {canSettleAll && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-500/5 border border-blue-500/20 px-2.5 py-1.5">
          <span className="text-[11px] text-muted-foreground font-medium">
            {outstandingSplits.length} co-founders owe you {formatCurrency(outstandingSplits.reduce((sum, s) => sum + s.amount, 0), currency)}
          </span>
          <button
            onClick={() => setSettleAllOpen(true)}
            className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors"
          >
            Settle All
          </button>
        </div>
      )}

      {transaction.splits.map((split) => {
        const splitId = split.id ?? "";
        const settledAmount = settledBySplit.get(splitId) || 0;
        const outstanding = Math.max(0, (split.amount || 0) - settledAmount);
        const isSettled = outstanding <= 0 || split.is_settled === true;
        const splitMember = memberById.get(split.profile_id);
        const name = splitMember?.user_name || split.profile_name || "Teammate";
        const isMine = split.profile_id === currentUserId;

        return (
          <div key={split.id ?? `${transaction.id}-${split.profile_id}`} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground font-medium">
              {name} · {formatCurrency(split.amount, currency)}
              {projectName && <span className="ml-1 text-[9px] text-muted-foreground/60">({projectName})</span>}
            </span>

            {isSettled ? (
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Check className="h-3 w-3" /> Settled
              </span>
            ) : isMine && isPayer ? (
              <span className="font-bold text-muted-foreground">Own share</span>
            ) : isMine && !isPayer && payerMember ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  You owe {formatCurrency(outstanding, currency)}
                </span>
                {payerMember.upi_id ? (
                  <>
                    <a
                      href={buildUpiLink(payerMember.upi_id, payerMember.user_name || "Team Member", outstanding, `Foundry settlement · ${transaction.description || transaction.category}`, currency)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-2 py-1 font-semibold text-primary-foreground shadow hover:bg-blue-600 transition-colors"
                    >
                      <Smartphone className="h-3 w-3" /> Pay
                    </a>
                    <button
                      onClick={() => setPendingAction({
                        splitId,
                        transactionId: transaction.id,
                        payerUserId: currentUserId,
                        payeeUserId: transaction.paid_by,
                        amount: outstanding,
                        direction: "pay",
                        payeeName: payerMember.user_name || "Team Member",
                      })}
                      className="rounded-lg bg-surface-muted border border-border px-2 py-1 font-semibold text-foreground hover:bg-surface-elevated transition-colors"
                    >
                      Mark as Paid
                    </button>
                    <button
                      onClick={() => handleCopy(payerMember.upi_id!, splitId)}
                      title={payerMember.upi_id}
                      className="rounded-lg p-1 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {copiedId === splitId ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </>
                ) : (
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 font-semibold text-muted-foreground border border-border" title="Recipient hasn't set a UPI ID yet">
                    UPI not set
                  </span>
                )}
              </span>
            ) : isPayer ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  Owes you {formatCurrency(outstanding, currency)}
                </span>
                <button
                  onClick={() => setPendingAction({
                    splitId,
                    transactionId: transaction.id,
                    payerUserId: split.profile_id,
                    payeeUserId: currentUserId,
                    amount: outstanding,
                    direction: "received",
                    payeeName: name,
                  })}
                  className="rounded-lg bg-surface-muted border border-border px-2 py-1 font-semibold text-foreground hover:bg-surface-elevated transition-colors"
                >
                  Mark as Received
                </button>
              </span>
            ) : (
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {formatCurrency(outstanding, currency)} outstanding
              </span>
            )}
          </div>
        );
      })}

      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={pendingAction?.direction === "pay" ? "Confirm payment?" : "Confirm receipt?"}
        description={
          pendingAction ? (
            <div>
              <p className="font-bold text-foreground">
                {pendingAction.direction === "pay"
                  ? `Did you pay ${formatCurrency(pendingAction.amount, currency)} to ${pendingAction.payeeName}?`
                  : `Did ${pendingAction.payeeName} pay you ${formatCurrency(pendingAction.amount, currency)}?`}
              </p>
              <p className="mt-1">
                This records a settlement against the original transaction. The transaction is never changed and this cannot be undone.
              </p>
            </div>
          ) : ""
        }
        confirmLabel={pendingAction?.direction === "pay" ? "Yes, Mark as Paid" : "Yes, Mark as Received"}
        variant="default"
        onConfirm={handleConfirm}
        onClose={() => setPendingAction(null)}
      />

      <ConfirmDialog
        isOpen={settleAllOpen}
        title="Settle All Balances"
        description={
          <div>
            <p className="font-bold text-foreground mb-2 text-xs">You are settling:</p>
            {outstandingSplits.length === 0 ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold py-2">
                You don't owe anyone right now.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-0.5">
                {outstandingSplits.map((s) => (
                  <div key={s.splitId} className="flex items-center justify-between rounded-xl bg-surface-muted border border-border px-3 py-2 text-xs">
                    <span className="font-bold text-foreground">{s.name}</span>
                    <span className="font-numeric font-extrabold text-emerald-600 dark:text-emerald-400">{formatCurrency(s.amount, currency)}</span>
                  </div>
                ))}
              </div>
            )}
            {outstandingSplits.length > 0 && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                <span>Total</span>
                <span className="font-numeric font-extrabold text-sm">
                  {formatCurrency(outstandingSplits.reduce((sum, s) => sum + s.amount, 0), currency)}
                </span>
              </div>
            )}
            {settleAllError && (
              <p className="mt-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400">
                {settleAllError}
              </p>
            )}
          </div>
        }
        confirmLabel={isSettlingAll ? "Settling…" : "Settle All"}
        variant="default"
        isLoading={isSettlingAll}
        onConfirm={handleSettleAll}
        onClose={() => setSettleAllOpen(false)}
      />
    </div>
  );
}
