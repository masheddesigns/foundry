"use client";

import { useMemo, useState } from "react";
import {
  Transaction, OrganizationMember, Settlement, Profile,
} from "@/types";
import { FinancialEngine } from "@/lib/financial-engine";
import { formatCurrency } from "@/lib/utils";
import { useSettleUp, membersToProfiles } from "@/features/shared/hooks/use-org-data";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Handshake, ArrowRightLeft, Check } from "lucide-react";

interface SettleUpPanelProps {
  transactions: Transaction[];
  settlements: Settlement[];
  members: OrganizationMember[];
  currentUserId: string;
  currency: string;
}

interface PendingSettle {
  personId: string;
  personName: string;
  amount: number;
}

export function SettleUpPanel({ transactions, settlements, members, currentUserId, currency }: SettleUpPanelProps) {
  const settleUpMutation = useSettleUp();
  const [pendingSettle, setPendingSettle] = useState<PendingSettle | null>(null);
  const [isSettling, setIsSettling] = useState(false);

  const profiles: Profile[] = useMemo(() => membersToProfiles(members), [members]);

  const balances = useMemo(
    () => FinancialEngine.calculateUserBalances(transactions, profiles, settlements, currentUserId),
    [transactions, profiles, settlements, currentUserId],
  );

  const pendingConstituentSplits = useMemo(() => {
    if (!pendingSettle) return [];
    return FinancialEngine.getConstituentSplits(
      transactions, settlements, currentUserId, pendingSettle.personId,
    );
  }, [pendingSettle, transactions, settlements, currentUserId]);

  const totalYouOwe = balances.youOwe.reduce((s, b) => s + b.amount, 0);
  const totalOwedToYou = balances.owedToYou.reduce((s, b) => s + b.amount, 0);
  const netBalance = totalOwedToYou - totalYouOwe;

  const handleSettleUp = async () => {
    if (!pendingSettle) return;
    setIsSettling(true);
    try {
      const results = FinancialEngine.getConstituentSplits(
        transactions, settlements, currentUserId, pendingSettle.personId,
      );
      const splitIds = results.map((r) => r.split.id).filter((id): id is string => !!id);
      if (splitIds.length > 0) {
        await settleUpMutation.mutateAsync({
          creditorId: pendingSettle.personId,
          splitIds,
        });
      }
      setPendingSettle(null);
    } catch (err) {
      console.error("Settle Up failed:", err);
    } finally {
      setIsSettling(false);
    }
  };

  if (balances.youOwe.length === 0 && balances.owedToYou.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-5 border border-border">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <Check className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">All settled up</h3>
            <p className="text-[11px] text-muted-foreground">No outstanding balances with any co-founder.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="glass-card rounded-2xl p-5 border border-amber-500/30 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <ArrowRightLeft className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">Spread Balances</h3>
            <p className="text-[11px] text-muted-foreground">
              Net: {netBalance > 0 ? `You are owed ${formatCurrency(netBalance, currency)}` : netBalance < 0 ? `You owe ${formatCurrency(Math.abs(netBalance), currency)}` : "Even"}
            </p>
          </div>
        </div>

        {balances.youOwe.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              You owe
            </div>
            {balances.youOwe.map((b) => (
              <div
                key={b.profileId}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted p-3 border border-border"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{b.profileName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {b.splitCount} expense{b.splitCount === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 font-numeric">
                    {formatCurrency(b.amount, currency)}
                  </span>
                  <button
                    onClick={() => setPendingSettle({ personId: b.profileId, personName: b.profileName, amount: b.amount })}
                    className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors"
                  >
                    Settle Up
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {balances.owedToYou.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Owed to you
            </div>
            {balances.owedToYou.map((b) => (
              <div
                key={b.profileId}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted p-3 border border-border"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{b.profileName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {b.splitCount} expense{b.splitCount === 1 ? "" : "s"} · they owe you
                  </div>
                </div>
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 font-numeric shrink-0">
                  {formatCurrency(b.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={pendingSettle !== null}
        title={`Settle up with ${pendingSettle?.personName ?? ""}?`}
        description={
          pendingSettle ? (
            <div className="space-y-3">
              <p className="text-xs text-foreground">
                This will mark <span className="font-bold">{pendingConstituentSplits.length} expense{pendingConstituentSplits.length === 1 ? "" : "s"}</span> as paid
                across {new Set(pendingConstituentSplits.map((r) => r.transaction.id)).size} transaction{new Set(pendingConstituentSplits.map((r) => r.transaction.id)).size === 1 ? "" : "s"}:
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-0.5">
                {pendingConstituentSplits.map((r, i) => (
                  <div key={`${r.transaction.id}-${r.split.id ?? i}`} className="flex items-center justify-between rounded-xl bg-surface-muted border border-border px-3 py-2 text-xs">
                    <div className="min-w-0 pr-2 space-y-0.5">
                      <div className="text-foreground truncate font-bold">
                        {r.transaction.description || r.transaction.category}
                      </div>
                      {r.transaction.split_mode && (
                        <div className="text-[10px] text-muted-foreground capitalize">
                          {r.transaction.split_mode} split
                        </div>
                      )}
                    </div>
                    <span className="font-numeric font-extrabold text-rose-600 dark:text-rose-400 shrink-0">
                      {formatCurrency(r.outstanding, currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                <span>Total Settlement</span>
                <span className="font-numeric font-extrabold text-sm">
                  {formatCurrency(pendingSettle.amount, currency)}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Settlement records are created against the original transactions and cannot be undone.
              </p>
            </div>
          ) : ""
        }
        confirmLabel={isSettling ? "Settling…" : `Settle ${pendingSettle ? formatCurrency(pendingSettle.amount, currency) : ""}`}
        variant="default"
        isLoading={isSettling}
        onConfirm={handleSettleUp}
        onClose={() => setPendingSettle(null)}
      />
    </>
  );
}
