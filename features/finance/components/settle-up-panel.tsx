"use client";

import { useMemo, useState } from "react";
import {
  Transaction, OrganizationMember, Settlement, Profile, Project,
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
  projects: Project[];
  currentUserId: string;
  currency: string;
}

interface PendingSettle {
  mode: "settle_up" | "mark_received";
  personId: string;
  personName: string;
  amount: number;
}

export function SettleUpPanel({ transactions, settlements, members, projects, currentUserId, currency }: SettleUpPanelProps) {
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
    const debtorId = pendingSettle.mode === "settle_up" ? currentUserId : pendingSettle.personId;
    const creditorId = pendingSettle.mode === "settle_up" ? pendingSettle.personId : currentUserId;
    return FinancialEngine.getConstituentSplits(
      transactions, settlements, debtorId, creditorId,
    );
  }, [pendingSettle, transactions, settlements, currentUserId]);

  const totalYouOwe = balances.youOwe.reduce((s, b) => s + b.amount, 0);
  const totalOwedToYou = balances.owedToYou.reduce((s, b) => s + b.amount, 0);
  const netBalance = totalOwedToYou - totalYouOwe;

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const balancesWithProjects = useMemo(() => {
    type B = { profileId: string; profileName: string; amount: number; splitCount: number };
    const enrich = (list: B[]) =>
      list.map((b) => {
        const projectIds = new Set<string>();
        transactions
          .filter((t) => t.scope === "project" && t.type === "expense" && t.splits && t.splits.length > 1)
          .forEach((t) => {
            const hasPerson = t.splits!.some((s) => s.profile_id === b.profileId);
            const hasOther = t.splits!.some((s) => s.profile_id !== t.paid_by && s.profile_id === b.profileId);
            if (hasPerson || hasOther) {
              if (t.project_id) projectIds.add(t.project_id);
            }
          });
        return { ...b, projectIds: Array.from(projectIds) };
      });
    return { youOwe: enrich(balances.youOwe), owedToYou: enrich(balances.owedToYou) };
  }, [balances, transactions]);

  const handleSettleUp = async () => {
    if (!pendingSettle) return;
    setIsSettling(true);
    try {
      const debtorId = pendingSettle.mode === "settle_up" ? currentUserId : pendingSettle.personId;
      const creditorId = pendingSettle.mode === "settle_up" ? pendingSettle.personId : currentUserId;
      const results = FinancialEngine.getConstituentSplits(
        transactions, settlements, debtorId, creditorId,
      );
      const splitIds = results.map((r) => r.split.id).filter((id): id is string => !!id);
      if (splitIds.length > 0) {
        await settleUpMutation.mutateAsync({
          creditorId,
          splitIds,
          payerId: debtorId,
        });
      }
      setPendingSettle(null);
    } catch (err) {
      console.error("Settlement action failed:", err);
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
            <h3 className="text-sm font-bold text-foreground">Co-founder Balances</h3>
            <p className="text-[11px] text-muted-foreground">
              {netBalance > 0 ? `Owed to you ${formatCurrency(netBalance, currency)} total` : netBalance < 0 ? `You owe ${formatCurrency(Math.abs(netBalance), currency)} total` : "All even"}
            </p>
          </div>
        </div>

        {balancesWithProjects.youOwe.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              YOU OWE
            </div>
            {balancesWithProjects.youOwe.map((b) => (
              <div
                key={b.profileId}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted p-3 border border-border"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">You owe {b.profileName} {formatCurrency(b.amount, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {b.splitCount} expense{b.splitCount === 1 ? "" : "s"}
                    {b.projectIds.length > 0 && b.projectIds.map((pid) => (
                      <span key={pid} className="ml-1">· {projectMap.get(pid)}</span>
                    ))}
                    · settle to clear
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setPendingSettle({ mode: "settle_up", personId: b.profileId, personName: b.profileName, amount: b.amount })}
                    className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground shadow hover:bg-blue-600 transition-colors"
                  >
                    Settle Up
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {balancesWithProjects.owedToYou.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              OWED TO YOU
            </div>
            {balancesWithProjects.owedToYou.map((b) => (
              <div
                key={b.profileId}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted p-3 border border-border"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{b.profileName} owes you {formatCurrency(b.amount, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {b.splitCount} expense{b.splitCount === 1 ? "" : "s"}
                    {b.projectIds.length > 0 && b.projectIds.map((pid) => (
                      <span key={pid} className="ml-1">· {projectMap.get(pid)}</span>
                    ))}
                    · awaiting your confirmation
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setPendingSettle({ mode: "mark_received", personId: b.profileId, personName: b.profileName, amount: b.amount })}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow hover:bg-emerald-500 transition-colors"
                  >
                    Confirm Received
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={pendingSettle !== null}
        title={pendingSettle?.mode === "settle_up" ? `Settle up with ${pendingSettle.personName}` : `Mark payment from ${pendingSettle?.personName ?? ""}`}
        description={
          pendingSettle ? (
            <div className="space-y-3">
              <p className="text-xs text-foreground">
                {pendingSettle.mode === "settle_up" ? (
                  <>You are paying <span className="font-bold">{pendingSettle.personName}</span> <span className="font-extrabold font-numeric">{formatCurrency(pendingSettle.amount, currency)}</span> for:</>
                ) : (
                  <><span className="font-bold">{pendingSettle.personName}</span> has paid you <span className="font-extrabold font-numeric">{formatCurrency(pendingSettle.amount, currency)}</span> for:</>
                )}
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-0.5">
                {pendingConstituentSplits.map((r, i) => (
                  <div key={`${r.transaction.id}-${r.split.id ?? i}`} className="flex items-center justify-between rounded-xl bg-surface-muted border border-border px-3 py-2 text-xs">
                    <div className="min-w-0 pr-2 space-y-0.5">
                      <div className="text-foreground truncate font-bold">
                        {r.transaction.description || r.transaction.category}
                      </div>
                    </div>
                    <span className="font-numeric font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                      {formatCurrency(r.outstanding, currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                <span>Total</span>
                <span className="font-numeric font-extrabold text-sm">
                  {formatCurrency(pendingSettle.amount, currency)}
                </span>
              </div>
            </div>
          ) : ""
        }
        confirmLabel={isSettling ? "Recording…" : pendingSettle?.mode === "settle_up" ? "Mark as Paid" : "Confirm Received"}
        variant="default"
        isLoading={isSettling}
        onConfirm={handleSettleUp}
        onClose={() => setPendingSettle(null)}
      />
    </>
  );
}
