"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Transaction, TransactionType, Project, TaskPriority, OrgRole } from "@/types";
import { getCurrencySymbol } from "@/lib/utils";
import { useOrg } from "@/components/org-context";
import {
  useCreateTransaction,
  useUpdateTransaction,
  useOrgMembers,
  useProjects,
  useCurrentUser,
  useCategories,
  useCreateTask,
  useCreateNote,
  useCreateCalendarEvent,
} from "@/features/shared/hooks/use-org-data";
import { X, DollarSign, ArrowUpRight, TrendingDown, RefreshCw, Check, ListTodo, StickyNote, CalendarDays, Plus, HelpCircle, Info } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { useMounted } from "@/hooks/use-mounted";
import { CategorySelect } from "@/components/category-select";

export type QuickAddKind = "transaction" | "task" | "note" | "event";

/**
 * Mirrors FinancialEngine.isFounderCompensation so the Quick Add intent
 * detection stays consistent with how analytics classifies expenses.
 * Case-insensitive keyword match over common compensation spellings.
 */
function isCompensationCategory(category: string): boolean {
  const c = (category || "").trim().toLowerCase();
  return /(salary|compensation|withdrawal|withdraw|draw|payroll|stipend|founder pay)/.test(c);
}

function toLocalDatetime(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${min}`;
}

interface QuickAddSheetProps {
  isOpen: boolean;
  onClose: () => void;
  transactionToEdit?: Transaction | null;
  onSaved?: () => void;
  initialKind?: QuickAddKind;
}

export function QuickAddSheet({ isOpen, onClose, transactionToEdit, onSaved, initialKind }: QuickAddSheetProps) {
  const amountInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const mounted = useMounted();
  const { currentOrg } = useOrg();
  const { data: members = [] } = useOrgMembers();
  const { data: projects = [] } = useProjects();
  const { data: current } = useCurrentUser();
  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();
  const createTask = useCreateTask();
  const createNote = useCreateNote();
  const createEvent = useCreateCalendarEvent();
  const { data: categories = [] } = useCategories();
  const expenseCategories = categories.filter((c) => c.type === "expense").map((c) => c.name);

  const currentProfile = current?.profile ?? null;

  const payerOptions =
    members.length > 0
      ? members.map((m) => ({ id: m.user_id, name: m.user_name || (m.user_email ? m.user_email.split("@")[0] : "Team Member") }))
      : currentProfile
        ? [{ id: currentProfile.id, name: currentProfile.name }]
        : [];

  // Universal Quick Add kind selector. The edit flow is transaction-only.
  const [kind, setKind] = useState<QuickAddKind>(transactionToEdit ? "transaction" : (initialKind ?? "transaction"));

  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [paidBy, setPaidBy] = useState<string>(payerOptions[0]?.id || "");
  const [projectId, setProjectId] = useState<string>(projects[0]?.id || "");
  const [enableSplit, setEnableSplit] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  // Task / Note / Event form state.
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium");
  const [taskAssignee, setTaskAssignee] = useState<string>("");
  const [taskDueDate, setTaskDueDate] = useState<string>("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [createSubtasks, setCreateSubtasks] = useState<string[]>([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [taskProjectId, setTaskProjectId] = useState<string>(projects[0]?.id || "");
  const [noteProjectId, setNoteProjectId] = useState<string>(projects[0]?.id || "");
  const [eventProjectId, setEventProjectId] = useState<string>("");

  const orgCurrency = currentOrg?.currency || "INR";
  const currencySymbol = getCurrencySymbol(orgCurrency);

  const [seedKey, setSeedKey] = useState<string | null>(null);
  const seedFor = transactionToEdit?.id ?? (isOpen ? "__new__" : null);

  const [scope, setScope] = useState<"project" | "personal">("project");
  const [splitMode, setSplitMode] = useState<"equal" | "percentage" | "shares" | "exact">("equal");
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>(
    payerOptions.map((p) => p.id)
  );
  const [customPercentages, setCustomPercentages] = useState<Record<string, string>>({});
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [customExacts, setCustomExacts] = useState<Record<string, string>>({});
  const [intentId, setIntentId] = useState<string>("solo_expense");
  const [transactionDate, setTransactionDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  // Seed form on open or when transactionToEdit changes
  if (isOpen && seedFor !== seedKey) {
    setSeedKey(seedFor);
    if (transactionToEdit) {
      setKind("transaction");
      setType(transactionToEdit.type);
      setAmount(transactionToEdit.amount.toString());
      setCategory(transactionToEdit.category);
      setDescription(transactionToEdit.description || "");
      setPaidBy(transactionToEdit.paid_by);
      setProjectId(transactionToEdit.project_id || "");
      const editScope = transactionToEdit.scope || (transactionToEdit.splits && transactionToEdit.splits.length > 0 ? "project" : "personal");
      setScope(editScope);
      const editSplit = transactionToEdit.splits && transactionToEdit.splits.length > 1;
      setEnableSplit(editSplit);
      const mode = transactionToEdit.split_mode || "equal";
      setSplitMode(mode);

      // Derive the intent id so the correct form fields render on edit.
      let editIntent = "solo_expense";
      if (editScope === "personal") editIntent = "personal";
      else if (transactionToEdit.type === "income") editIntent = "revenue";
      else if (transactionToEdit.type === "funding") editIntent = "funding";
      else if (isCompensationCategory(transactionToEdit.category)) editIntent = "compensation";
      else if (editSplit) editIntent = "shared_expense";
      setIntentId(editIntent);

      const pIds = transactionToEdit.splits && transactionToEdit.splits.length > 0
        ? transactionToEdit.splits.map((s) => s.profile_id)
        : payerOptions.map((p) => p.id);
      setSelectedParticipantIds(pIds);

      const pMap: Record<string, string> = {};
      const sMap: Record<string, string> = {};
      const eMap: Record<string, string> = {};
      (transactionToEdit.splits || []).forEach((s) => {
        if (s.percentage != null) pMap[s.profile_id] = s.percentage.toString();
        if (s.shares != null) sMap[s.profile_id] = s.shares.toString();
        if (s.amount != null) eMap[s.profile_id] = s.amount.toString();
      });
      setCustomPercentages(pMap);
       setCustomShares(sMap);
       setCustomExacts(eMap);
       const editDate = transactionToEdit.transaction_date ? transactionToEdit.transaction_date.slice(0, 10) : new Date().toISOString().slice(0, 10);
       setTransactionDate(editDate);
     } else {
       setKind(initialKind ?? "transaction");
       setType("expense");
       setAmount("");
       setCategory("");
       setDescription("");
       setPaidBy(payerOptions[0]?.id || "");
       setProjectId(projects[0]?.id || "");
       setScope("project");
       setEnableSplit(false);
       setIntentId("solo_expense");
       setSplitMode("equal");
       setSelectedParticipantIds(payerOptions.map((p) => p.id));
       setCustomPercentages({});
       setCustomShares({});
       setCustomExacts({});
       setTransactionDate(new Date().toISOString().slice(0, 10));
      setTaskTitle("");
      setTaskDescription("");
      setTaskPriority("medium");
      setTaskAssignee("");
      setTaskDueDate("");
      setTaskProjectId(projects[0]?.id || "");
      setCreateSubtasks([]);
      setSubtaskTitle("");
      setNoteTitle("");
      setNoteContent("");
      setNoteProjectId(projects[0]?.id || "");
      setEventTitle("");
      setEventDescription("");
      setEventLocation("");
      const now = new Date();
      setEventStart(toLocalDatetime(now));
      setEventEnd(toLocalDatetime(new Date(now.getTime() + 60 * 60 * 1000)));
      setEventProjectId("");
    }
    setErrorMessage("");
  }

  // Default a fresh form to the first expense category once the org list
  // loads (render-time adjustment, same documented pattern as the seeding
  // block above). Never overrides an explicit selection or an edit target.
  if (
    isOpen &&
    !transactionToEdit &&
    seedKey === "__new__" &&
    !category &&
    expenseCategories.length > 0
  ) {
    setCategory(expenseCategories[0]);
  }

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      setTimeout(() => amountInputRef.current?.focus(), 150);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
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

  if (!isOpen || !mounted) return null;

  const closeAfterSave = () => {
    setAmount("");
    setDescription("");
    setTransactionDate(new Date().toISOString().slice(0, 10));
    setTaskTitle("");
    setTaskDescription("");
    setNoteTitle("");
    setNoteContent("");
    setEventTitle("");
    setEventDescription("");
    setEventLocation("");
    if (onSaved) onSaved();
    onClose();
  };

  const handleTransactionSubmit = async () => {
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setErrorMessage("Please enter a valid positive amount.");
      return;
    }
    if (!category.trim()) {
      setErrorMessage("Please select or enter a category.");
      return;
    }

    let splitsPayload: Array<{
      profile_id: string;
      amount: number;
      percentage?: number | null;
      shares?: number | null;
    }> = [];

    let effectiveSplitMode = splitMode;

    if (scope === "personal") {
      effectiveSplitMode = "equal";
      splitsPayload = [
        {
          profile_id: paidBy || (currentProfile ? currentProfile.id : payerOptions[0]?.id),
          amount: parsedAmount,
        },
      ];
    } else if (enableSplit && type === "expense") {
      const payerId = paidBy || currentProfile?.id || "";
      let activePIds = selectedParticipantIds.length > 0 ? [...selectedParticipantIds] : payerOptions.map((p) => p.id);
      if (!activePIds.includes(payerId)) {
        activePIds = [...activePIds, payerId];
      }

      if (splitMode === "equal") {
        const baseAmount = parsedAmount / activePIds.length;
        const roundedAmounts = activePIds.map((id) => ({
          profile_id: id,
          amount: Math.round(baseAmount * 100) / 100,
        }));
        const totalRounded = roundedAmounts.reduce((sum, s) => sum + s.amount, 0);
        const remainder = Math.round((parsedAmount - totalRounded) * 100) / 100;
        if (roundedAmounts.length > 0) {
          roundedAmounts[roundedAmounts.length - 1].amount = Math.round((roundedAmounts[roundedAmounts.length - 1].amount + remainder) * 100) / 100;
        }
        splitsPayload = roundedAmounts;
      } else if (splitMode === "percentage") {
        let pctSum = 0;
        splitsPayload = activePIds.map((id) => {
          const pct = parseFloat(customPercentages[id] || "0") || 0;
          pctSum += pct;
          const amt = parsedAmount * (pct / 100);
          return {
            profile_id: id,
            amount: amt,
            percentage: pct,
          };
        });

        if (Math.abs(pctSum - 100) > 0.05) {
          setErrorMessage(`Percentages must sum to 100% (currently ${pctSum.toFixed(1)}%).`);
          return;
        }
      } else if (splitMode === "shares") {
        let totalShares = 0;
        activePIds.forEach((id) => {
          const s = Math.max(1, parseInt(customShares[id] || "1", 10) || 1);
          totalShares += s;
        });

        splitsPayload = activePIds.map((id) => {
          const s = Math.max(1, parseInt(customShares[id] || "1", 10) || 1);
          const amt = parsedAmount * (s / totalShares);
          return {
            profile_id: id,
            amount: amt,
            shares: s,
          };
        });
      } else if (splitMode === "exact") {
        let exactSum = 0;
        splitsPayload = activePIds.map((id) => {
          const amt = parseFloat(customExacts[id] || "0") || 0;
          exactSum += amt;
          return {
            profile_id: id,
            amount: amt,
          };
        });

        if (Math.abs(exactSum - parsedAmount) > 0.05) {
          setErrorMessage(
            `Exact allocations must sum to total amount ${currencySymbol}${parsedAmount.toFixed(2)} (currently ${currencySymbol}${exactSum.toFixed(2)}).`
          );
          return;
        }
      }
    } else {
      effectiveSplitMode = "equal";
      splitsPayload = [
        {
          profile_id: paidBy || (currentProfile ? currentProfile.id : payerOptions[0]?.id),
          amount: parsedAmount,
        },
      ];
    }

    const authUserId = currentProfile?.id || paidBy || payerOptions[0]?.id;
    const isPersonal = scope === "personal";

    if (transactionToEdit) {
      await updateTransaction.mutateAsync({
        txId: transactionToEdit.id,
        input: {
          type,
          scope: isPersonal ? "personal" : "project",
          amount: parsedAmount,
          category,
          description: description || null,
          paid_by: isPersonal ? authUserId : paidBy,
          project_id: isPersonal ? null : (projectId || null),
          split_mode: effectiveSplitMode,
          splits: splitsPayload,
          transaction_date: transactionDate,
        },
      });
    } else {
      await createTransaction.mutateAsync({
        type,
        scope: isPersonal ? "personal" : "project",
        amount: parsedAmount,
        currency: currentOrg?.currency || "INR",
        category,
        description: description || null,
        paid_by: isPersonal ? authUserId : paidBy,
        project_id: isPersonal ? null : (projectId || null),
        payment_method: "card",
        transaction_date: transactionDate ? new Date(transactionDate).toISOString() : new Date().toISOString(),
        split_mode: effectiveSplitMode,
        splits: splitsPayload,
      });
    }
  };

  const handleAddSubtask = () => {
    if (!subtaskTitle.trim()) return;
    setCreateSubtasks([...createSubtasks, subtaskTitle.trim()]);
    setSubtaskTitle("");
  };

  const handleTaskSubmit = async () => {
    if (!taskTitle.trim()) return;
    const created = await createTask.mutateAsync({
      project_id: taskProjectId,
      title: taskTitle.trim(),
      description: taskDescription.trim() || null,
      priority: taskPriority,
      assignee_id: taskAssignee || null,
      due_date: taskDueDate ? new Date(`${taskDueDate}T12:00:00`).toISOString() : null,
    });
    for (const st of createSubtasks) {
      await createTask.mutateAsync({
        project_id: taskProjectId,
        parent_task_id: created.id,
        title: st,
        status: "todo",
        priority: "medium",
        assignee_id: taskAssignee || null,
      });
    }
    setCreateSubtasks([]);
  };

  const handleNoteSubmit = async () => {
    if (!noteTitle.trim()) return;
    await createNote.mutateAsync({
      projectId: noteProjectId,
      input: {
        title: noteTitle.trim(),
        content: noteContent.trim() || undefined,
      },
    });
  };

  const handleEventSubmit = async () => {
    if (!eventTitle.trim()) {
      setErrorMessage("Event title is required.");
      return;
    }
    if (!eventStart || !eventEnd) {
      setErrorMessage("Start and end date/time are required.");
      return;
    }
    const start = new Date(eventStart);
    const end = new Date(eventEnd);
    if (end <= start) {
      setErrorMessage("End time must be after start time.");
      return;
    }
    await createEvent.mutateAsync({
      project_id: eventProjectId || null,
      task_id: null,
      title: eventTitle.trim(),
      description: eventDescription.trim() || null,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      location: eventLocation.trim() || null,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage("");
    try {
      if (kind === "task") {
        await handleTaskSubmit();
      } else if (kind === "note") {
        await handleNoteSubmit();
      } else if (kind === "event") {
        await handleEventSubmit();
      } else {
        await handleTransactionSubmit();
      }
      closeAfterSave();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setIsSaving(false);
    }
  };

  const categoryNamesForType = (t: string): string[] =>
    categories.filter((c) => c.type === t).map((c) => c.name);

  const defaultCategoryForType = (t: string): string => {
    const names = categoryNamesForType(t);
    if (t === "funding") return names.includes("Founder Funding") ? "Founder Funding" : (names[0] || "");
    if (t === "income") return names.includes("Revenue") ? "Revenue" : (names[0] || "");
    return names[0] || "";
  };

  const clearSplitState = () => {
    setSplitMode("equal");
    setCustomPercentages({});
    setCustomShares({});
    setCustomExacts({});
  };

  // Centralized intent selection. Resets every piece of intent-dependent state
  // so a stale category/split/participant config never survives an intent switch.
  const handleSelectIntent = (intent: {
    id: string;
    scope: "project" | "personal";
    type: TransactionType;
    enableSplit: boolean;
    isCompensation?: boolean;
  }) => {
    setIntentId(intent.id);
    setScope(intent.scope);
    setType(intent.type);
    setEnableSplit(intent.enableSplit);
    setErrorMessage("");

    // Split controls only exist for shared expense; reset split config otherwise.
    if (!intent.enableSplit) clearSplitState();

    const authUserId = currentProfile?.id || payerOptions[0]?.id || "";
    if (intent.scope === "personal") {
      setPaidBy(authUserId);
      setProjectId("");
      setSelectedParticipantIds(authUserId ? [authUserId] : []);
    } else {
      setSelectedParticipantIds(payerOptions.map((p) => p.id));
    }

    if (intent.isCompensation) {
      setCategory("Founder Salary");
    } else {
      const validNames = categoryNamesForType(intent.type);
      if (isCompensationCategory(category) || !validNames.includes(category)) {
        setCategory(defaultCategoryForType(intent.type));
      }
    }
  };

  const handleSelectPersonalSubtype = (subtype: TransactionType) => {
    setType(subtype);
    setEnableSplit(false);
    setErrorMessage("");
    const validNames = categoryNamesForType(subtype);
    if (isCompensationCategory(category) || !validNames.includes(category)) {
      setCategory(defaultCategoryForType(subtype));
    }
  };

  const KIND_OPTIONS: { id: QuickAddKind; label: string; icon: typeof DollarSign; color: string }[] = [
    { id: "transaction", label: "Transaction", icon: DollarSign, color: "text-rose-600 dark:text-rose-400" },
    { id: "task", label: "Task", icon: ListTodo, color: "text-primary" },
    { id: "note", label: "Note", icon: StickyNote, color: "text-amber-600 dark:text-amber-400" },
    { id: "event", label: "Event", icon: CalendarDays, color: "text-emerald-600 dark:text-emerald-400" },
  ];

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
      suppressHydrationWarning
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-border/80 dark:border-white/10 shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden cursor-default"
        role="dialog"
        aria-modal="true"
        aria-label={transactionToEdit ? "Edit transaction" : "Quick add"}
      >
        {/* Visual drag handle for mobile viewports */}
        <div className="w-12 h-1.5 rounded-full bg-border/60 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 shrink-0 bg-surface/90 backdrop-blur-md">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-rose-600 dark:text-rose-400" /> {transactionToEdit ? "Edit Transaction" : "Quick Add"}
          </h3>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {kind === "transaction" && (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
              {/* Kind selector (hidden in transaction edit flow) */}
              {!transactionToEdit && (
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
                  {KIND_OPTIONS.map((k) => {
                    const Icon = k.icon;
                    const isActive = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setKind(k.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                          isActive
                            ? "bg-surface text-foreground shadow border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${k.color}`} />
                        <span>{k.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Intent-First Category Selector: WHAT HAPPENED? */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">What happened?</label>
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(true)}
                    className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" /> What should I choose?
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-surface-muted p-1 border border-border no-scrollbar touch-pan-x sm:grid sm:grid-cols-6">
                  {[
                    { id: "shared_expense", label: "Shared Expense", emoji: "🤝", scope: "project", type: "expense", enableSplit: false, subtitle: "Business cost shared by founders" },
                    { id: "solo_expense", label: "Business Expense", emoji: "💸", scope: "project", type: "expense", enableSplit: false, subtitle: "Business cost paid by one founder" },
                    { id: "revenue", label: "Money Received", emoji: "💰", scope: "project", type: "income", enableSplit: false, subtitle: "Money received from clients" },
                    { id: "funding", label: "Money Put Into Business", emoji: "🪙", scope: "project", type: "funding", enableSplit: false, subtitle: "Your own money added to the business" },
                    { id: "compensation", label: "Paying a Founder", emoji: "💳", scope: "project", type: "expense", enableSplit: false, subtitle: "Business money paid to a founder" },
                    { id: "personal", label: "Personal Money", emoji: "🔒", scope: "personal", type: "expense", enableSplit: false, subtitle: "Your personal spending and income" },
                  ].map((cat) => {
                    const isActive = intentId === cat.id;

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          handleSelectIntent({
                            id: cat.id,
                            scope: cat.scope as "project" | "personal",
                            type: cat.type as TransactionType,
                            enableSplit: cat.enableSplit,
                            isCompensation: cat.id === "compensation",
                          })
                        }
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-2 text-[10px] sm:text-[11px] font-bold transition-all shrink-0 min-w-[100px] sm:min-w-0 ${
                          isActive
                            ? "bg-surface text-foreground shadow border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span className="text-sm">{cat.emoji}</span>
                        <span className="text-center leading-tight whitespace-nowrap sm:whitespace-normal">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sub-selector for Personal Money */}
              {scope === "personal" && (
                <div className="space-y-2 rounded-2xl bg-purple-500/5 p-3 border border-purple-500/20">
                  <div className="flex items-center justify-between text-xs font-bold text-purple-600 dark:text-purple-400">
                    <span className="flex items-center gap-1">🔒 Personal Money (Kept Separate from Business)</span>
                    <span className="text-[10px] bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">Private</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 bg-surface-muted p-1 rounded-xl border border-border">
                    {[
                      { id: "expense", label: "Personal Expense", subtitle: "Money you spent personally", icon: TrendingDown, color: "text-rose-600 dark:text-rose-400" },
                      { id: "income", label: "Personal Income", subtitle: "Money you received personally", icon: ArrowUpRight, color: "text-emerald-600 dark:text-emerald-400" },
                      { id: "transfer", label: "Personal Transfer", subtitle: "Moving your own money", icon: RefreshCw, color: "text-sky-600 dark:text-sky-400" },
                    ].map((t) => {
                      const Icon = t.icon;
                      const isActive = type === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectPersonalSubtype(t.id as TransactionType)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                            isActive
                              ? "bg-surface text-foreground shadow border border-border"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Icon className={`h-4 w-4 ${t.color}`} />
                          <span className="text-center leading-tight">{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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

              {/* Date Picker */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Date</label>
                <input
                  type="date"
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Category</label>
                  <CategorySelect
                    value={category}
                    onChange={setCategory}
                    type={type}
                    className="mt-1"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-1">
                    <label className="text-xs font-semibold text-muted-foreground">
                      {type === "funding"
                        ? "Contributed By"
                        : type === "income"
                        ? "Received By"
                        : type === "transfer"
                        ? "From Account"
                        : "Paid By"}
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveTooltip(activeTooltip === "payer" ? null : "payer")}
                      className="text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                      title="Info"
                    >
                      <HelpCircle className="h-3 w-3" />
                    </button>
                  </div>

                  {activeTooltip === "payer" && (
                    <div className="mt-1 rounded-xl bg-surface p-2 text-[11px] text-muted-foreground border border-border shadow-md animate-fade-in">
                      {type === "funding"
                        ? "Which founder put their own money into the business? This is funding, not customer revenue."
                        : type === "income"
                        ? "Who received the business payment? This records who handled the money."
                        : "Who actually paid this business expense? This helps Foundry work out who should be reimbursed."}
                    </div>
                  )}

                  {scope === "personal" ? (
                    <div className="mt-1 w-full rounded-xl bg-surface-muted border border-border p-2.5 text-xs font-bold text-foreground opacity-90 flex items-center justify-between">
                      <span>👤 {currentProfile?.name || payerOptions.find((p) => p.id === paidBy)?.name || "You"} (Authenticated User)</span>
                      <span className="text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded font-extrabold border border-purple-500/20">
                        Locked
                      </span>
                    </div>
                  ) : (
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
                  )}
                </div>
              </div>

              {/* Project Association (Project Venture Scope Only) */}
              {scope === "project" && (
                <div>
                  <div className="flex items-center gap-1">
                    <label className="text-xs font-semibold text-muted-foreground">Project Association</label>
                    <button
                      type="button"
                      onClick={() => setActiveTooltip(activeTooltip === "project" ? null : "project")}
                      className="text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                      title="Info"
                    >
                      <HelpCircle className="h-3 w-3" />
                    </button>
                  </div>

                  {activeTooltip === "project" && (
                    <div className="mt-1 rounded-xl bg-surface p-2 text-[11px] text-muted-foreground border border-border shadow-md animate-fade-in">
                      Optional. Link this transaction to a project to track that project&apos;s revenue and expenses.
                    </div>
                  )}

                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">None (General Org Venture)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Vendor / Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    type === "funding"
                      ? "e.g. Initial capital contribution"
                      : type === "income"
                      ? "e.g. Client retainer / Stripe payout"
                      : type === "transfer"
                      ? "e.g. Bank transfer to wallet"
                      : "e.g. AWS & Vercel billing"
                  }
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              {/* Split Expense Editor (STRICTLY for Shared Project Expenses Only) */}
              {intentId === "shared_expense" && (
                <div className="space-y-3 rounded-2xl bg-surface-muted p-3.5 border border-border">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div>
                        <div className="text-xs font-bold text-foreground">Split Expense</div>
                        <div className="text-[11px] text-muted-foreground">Divide cost among co-founders</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTooltip(activeTooltip === "split" ? null : "split")}
                        className="text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                        title="Info"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="checkbox"
                      checked={enableSplit}
                      onChange={(e) => setEnableSplit(e.target.checked)}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                    />
                  </div>

                  {activeTooltip === "split" && (
                    <div className="rounded-xl bg-surface p-2 text-[11px] text-muted-foreground border border-border shadow-md animate-fade-in">
                      Use this when the expense should be shared between founders. Foundry will calculate who owes whom.
                    </div>
                  )}

                  {enableSplit && (
                    <div className="space-y-3 pt-2 border-t border-border/60">
                      {/* Split Mode Tabs */}
                      <div className="grid grid-cols-4 gap-1 rounded-xl bg-surface p-1 border border-border">
                        {[
                          { id: "equal", label: "Equal (=)" },
                          { id: "percentage", label: "Percentage (%)" },
                          { id: "shares", label: "Shares (#)" },
                          { id: "exact", label: "Exact (" + currencySymbol + ")" },
                        ].map((m) => {
                          const isActive = splitMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSplitMode(m.id as any)}
                              className={`rounded-lg py-1.5 px-1 text-center text-[11px] font-bold transition-all ${
                                isActive
                                  ? "bg-primary text-primary-foreground shadow"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Mode Summary / Indicator Badges */}
                      {(() => {
                        const parsedAmt = parseFloat(amount) || 0;
                        const activePIds = selectedParticipantIds.length > 0 ? selectedParticipantIds : payerOptions.map((p) => p.id);

                        if (splitMode === "percentage") {
                          const pctSum = activePIds.reduce(
                            (acc, id) => acc + (parseFloat(customPercentages[id] || "0") || 0),
                            0
                          );
                          const isComplete = Math.abs(pctSum - 100) < 0.05;
                          return (
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-muted-foreground">Allocation Progress</span>
                              <span
                                className={`rounded-md px-2 py-0.5 border ${
                                  isComplete
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                    : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                }`}
                              >
                                {isComplete ? "100% Allocated" : `Remaining: ${(100 - pctSum).toFixed(1)}%`}
                              </span>
                            </div>
                          );
                        }

                        if (splitMode === "shares") {
                          const totalShares = activePIds.reduce(
                            (acc, id) => acc + (Math.max(1, parseInt(customShares[id] || "1", 10) || 1)),
                            0
                          );
                          return (
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-muted-foreground">Total Weight</span>
                              <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                                {totalShares} Total Shares
                              </span>
                            </div>
                          );
                        }

                        if (splitMode === "exact") {
                          const exactSum = activePIds.reduce(
                            (acc, id) => acc + (parseFloat(customExacts[id] || "0") || 0),
                            0
                          );
                          const rem = parsedAmt - exactSum;
                          const isComplete = Math.abs(rem) < 0.05;
                          return (
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-muted-foreground">Allocation Sum</span>
                              <span
                                className={`rounded-md px-2 py-0.5 border ${
                                  isComplete
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                }`}
                              >
                                {isComplete
                                  ? "Fully Allocated"
                                  : `Remaining: ${currencySymbol}${rem.toFixed(2)}`}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-muted-foreground">Per Participant</span>
                            <span className="rounded-md bg-surface px-2 py-0.5 text-foreground border border-border">
                              {currencySymbol}
                              {(activePIds.length > 0 ? parsedAmt / activePIds.length : 0).toFixed(2)} / person
                            </span>
                          </div>
                        );
                      })()}

                      {/* Participant Rows */}
                      <div className="space-y-2">
                        {payerOptions.map((p) => {
                          const isSelected = selectedParticipantIds.includes(p.id);
                          const isPayer = p.id === paidBy;
                          const parsedAmt = parseFloat(amount) || 0;
                          const activePIds = selectedParticipantIds;
                          const numActive = activePIds.length || 1;

                          let calculatedAmount = 0;
                          if (isSelected) {
                            if (splitMode === "equal") {
                              calculatedAmount = parsedAmt / numActive;
                            } else if (splitMode === "percentage") {
                              const pct = parseFloat(customPercentages[p.id] || "0") || 0;
                              calculatedAmount = parsedAmt * (pct / 100);
                            } else if (splitMode === "shares") {
                              const totalShares = activePIds.reduce(
                                (acc, id) => acc + (Math.max(1, parseInt(customShares[id] || "1", 10) || 1)),
                                0
                              );
                              const pShare = Math.max(1, parseInt(customShares[p.id] || "1", 10) || 1);
                              calculatedAmount = parsedAmt * (pShare / totalShares);
                            } else if (splitMode === "exact") {
                              calculatedAmount = parseFloat(customExacts[p.id] || "0") || 0;
                            }
                          }

                          return (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-2 rounded-xl p-2.5 border transition-all ${
                                isSelected ? "bg-surface border-border" : "bg-surface/50 border-border/40 opacity-60"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedParticipantIds([...selectedParticipantIds, p.id]);
                                    } else {
                                      if (selectedParticipantIds.length <= 1) return; // Must keep at least 1
                                      setSelectedParticipantIds(selectedParticipantIds.filter((id) => id !== p.id));
                                    }
                                  }}
                                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-foreground truncate flex items-center gap-1.5">
                                    {p.name}
                                    {isPayer && (
                                      <span className="rounded bg-rose-500/10 px-1.5 py-0.2 text-[9px] font-extrabold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                        Payer
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {isSelected && splitMode === "percentage" && (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      max="100"
                                      value={customPercentages[p.id] ?? ""}
                                      onChange={(e) =>
                                        setCustomPercentages({ ...customPercentages, [p.id]: e.target.value })
                                      }
                                      placeholder="0"
                                      className="w-14 rounded-lg bg-surface-muted border border-border p-1 text-center text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                                    />
                                    <span className="text-xs font-bold text-muted-foreground">%</span>
                                  </div>
                                )}

                                {isSelected && splitMode === "shares" && (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="1"
                                      min="1"
                                      value={customShares[p.id] ?? "1"}
                                      onChange={(e) =>
                                        setCustomShares({ ...customShares, [p.id]: e.target.value })
                                      }
                                      placeholder="1"
                                      className="w-14 rounded-lg bg-surface-muted border border-border p-1 text-center text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                                    />
                                    <span className="text-xs font-bold text-muted-foreground">share</span>
                                  </div>
                                )}

                                {isSelected && splitMode === "exact" && (
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs font-bold text-muted-foreground">{currencySymbol}</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={customExacts[p.id] ?? ""}
                                      onChange={(e) =>
                                        setCustomExacts({ ...customExacts, [p.id]: e.target.value })
                                      }
                                      placeholder="0.00"
                                      className="w-20 rounded-lg bg-surface-muted border border-border p-1 text-center text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                                    />
                                  </div>
                                )}

                                <div className="text-xs font-extrabold font-numeric text-foreground">
                                  {currencySymbol}
                                  {calculatedAmount.toFixed(2)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Sticky Footer CTA */}
            <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
              <button
                type="submit"
                disabled={isSaving || !parseFloat(amount)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 py-3.5 text-xs font-bold text-white shadow-lg shadow-rose-500/30 hover:opacity-95 transition-all disabled:opacity-50"
              >
                <Check className="h-4 w-4 stroke-[3]" /> {transactionToEdit ? "Update Transaction" : "Save Transaction"}
              </button>
            </div>
          </form>
        )}

        {kind === "task" && (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
              {!transactionToEdit && (
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
                  {KIND_OPTIONS.map((k) => {
                    const Icon = k.icon;
                    const isActive = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setKind(k.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                          isActive
                            ? "bg-surface text-foreground shadow border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${k.color}`} />
                        <span>{k.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {projects.length === 0 ? (
                <div className="rounded-2xl bg-surface-muted p-5 border border-border text-center space-y-2">
                  <ListTodo className="mx-auto h-6 w-6 text-muted-foreground" />
                  <div className="text-xs font-bold text-foreground">No projects yet</div>
                  <div className="text-[11px] text-muted-foreground">Create a project first to add tasks.</div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">Project</label>
                    <select
                      value={taskProjectId}
                      onChange={(e) => setTaskProjectId(e.target.value)}
                      required
                      className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.emoji} {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">Task Title</label>
                    <input
                      type="text"
                      required
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="e.g. Finalize investor deck"
                      className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">Description</label>
                    <textarea
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                      rows={2}
                      placeholder="Optional details"
                      className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground">Priority</label>
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                        className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground">Due Date</label>
                      <input
                        type="date"
                        value={taskDueDate}
                        onChange={(e) => setTaskDueDate(e.target.value)}
                        className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground">Assignee</label>
                    <select
                      value={taskAssignee}
                      onChange={(e) => setTaskAssignee(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {payerOptions.map((p) => (
                        <option key={p.id} value={p.id}>
                          👤 {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 rounded-xl bg-surface-muted p-3 border border-border">
                    <label className="text-xs font-semibold text-foreground">Subtasks (optional)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={subtaskTitle}
                        onChange={(e) => setSubtaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); handleAddSubtask(); }
                        }}
                        placeholder="e.g. Design mockups"
                        className="flex-1 rounded-lg bg-surface border border-border p-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubtask}
                        disabled={!subtaskTitle.trim()}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    {createSubtasks.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {createSubtasks.map((st, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-foreground pl-2">
                            <span className="text-primary font-bold">└</span> {st}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {errorMessage && (
                    <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                      {errorMessage}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Sticky Footer CTA */}
            <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
              <button
                type="submit"
                disabled={isSaving || !taskTitle.trim() || projects.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 py-3.5 text-xs font-bold text-white shadow-lg shadow-blue-500/30 hover:opacity-95 transition-all disabled:opacity-50"
              >
                <ListTodo className="h-4 w-4 stroke-[3]" /> Save Task
              </button>
            </div>
          </form>
        )}

        {kind === "note" && (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
              {!transactionToEdit && (
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
                  {KIND_OPTIONS.map((k) => {
                    const Icon = k.icon;
                    const isActive = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setKind(k.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                          isActive
                            ? "bg-surface text-foreground shadow border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${k.color}`} />
                        <span>{k.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Project (optional)</label>
                <select
                  value={noteProjectId}
                  onChange={(e) => setNoteProjectId(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="">No project (standalone note)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Note Title</label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. Call notes with design agency"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Content</label>
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  rows={4}
                  placeholder="Optional note details"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none resize-none"
                />
              </div>

              {errorMessage && (
                <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Sticky Footer CTA */}
            <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
              <button
                type="submit"
                disabled={isSaving || !noteTitle.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 py-3.5 text-xs font-bold text-white shadow-lg shadow-amber-500/30 hover:opacity-95 transition-all disabled:opacity-50"
              >
                <StickyNote className="h-4 w-4 stroke-[3]" /> Save Note
              </button>
            </div>
          </form>
        )}

        {kind === "event" && (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
              {!transactionToEdit && (
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
                  {KIND_OPTIONS.map((k) => {
                    const Icon = k.icon;
                    const isActive = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setKind(k.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[11px] font-bold transition-all ${
                          isActive
                            ? "bg-surface text-foreground shadow border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${k.color}`} />
                        <span>{k.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Event Title</label>
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g. Product demo with client"
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Starts</label>
                  <input
                    type="datetime-local"
                    required
                    value={eventStart}
                    onChange={(e) => setEventStart(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Ends</label>
                  <input
                    type="datetime-local"
                    required
                    value={eventEnd}
                    onChange={(e) => setEventEnd(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">Project Association</label>
                <select
                  value={eventProjectId}
                  onChange={(e) => setEventProjectId(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Location</label>
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Description</label>
                  <input
                    type="text"
                    value={eventDescription}
                    onChange={(e) => setEventDescription(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Sticky Footer CTA */}
            <div className="border-t border-border p-4 shrink-0 bg-surface/90 backdrop-blur-md">
              <button
                type="submit"
                disabled={isSaving || !eventTitle.trim() || !eventStart || !eventEnd}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 py-3.5 text-xs font-bold text-white shadow-lg shadow-emerald-500/30 hover:opacity-95 transition-all disabled:opacity-50"
              >
                <CalendarDays className="h-4 w-4 stroke-[3]" /> Save Event
              </button>
            </div>
          </form>
        )}

        {/* WHAT SHOULD I CHOOSE? Help Modal Overlay */}
        {isHelpOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsHelpOpen(false);
            }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in cursor-pointer sm:cursor-default"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full max-w-sm rounded-3xl border border-border/80 dark:border-white/10 p-5 shadow-2xl space-y-4 cursor-default"
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">WHAT SHOULD I CHOOSE?</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">🤝 Shared Expense</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Business expense shared between founders.</div>
                </div>
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">💸 Business Expense</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Business expense paid by one founder.</div>
                </div>
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">💰 Money Received</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Money received from a customer or client.</div>
                </div>
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">🪙 Money Put Into Business</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Your own money added to the business.</div>
                </div>
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">💳 Paying a Founder</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Business money paid to a founder.</div>
                </div>
                <div className="rounded-xl bg-surface-muted p-2.5 border border-border">
                  <div className="font-bold text-foreground">🔒 Personal Money</div>
                  <div className="text-muted-foreground text-[11px] mt-0.5">Your personal spending, income or transfers.</div>
                </div>
              </div>

              <div className="rounded-xl bg-primary/10 p-3 border border-primary/20 text-[11px] text-muted-foreground space-y-1">
                <div className="font-bold text-foreground">Not sure?</div>
                <div>If it happened to the business, choose a business option. If it happened to your personal money, choose Personal Money.</div>
              </div>

              <button
                type="button"
                onClick={() => setIsHelpOpen(false)}
                className="w-full rounded-xl bg-primary py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
