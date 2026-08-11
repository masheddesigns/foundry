"use client";

import { useState, useRef, useEffect } from "react";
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
import { X, DollarSign, ArrowUpRight, TrendingDown, RefreshCw, Check, ListTodo, StickyNote, CalendarDays, Plus } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { CategorySelect } from "@/components/category-select";

export type QuickAddKind = "transaction" | "task" | "note" | "event";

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

  // Seed the form when the dialog opens or the edit target changes. State is
  // adjusted during render (React-documented pattern) rather than in an effect.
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
      setEnableSplit(transactionToEdit.splits && transactionToEdit.splits.length > 0);
    } else {
      setKind(initialKind ?? "transaction");
      setType("expense");
      setAmount("");
      setCategory("");
      setDescription("");
      setPaidBy(payerOptions[0]?.id || "");
      setProjectId(projects[0]?.id || "");
      setEnableSplit(true);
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

  if (!isOpen) return null;

  const closeAfterSave = () => {
    setAmount("");
    setDescription("");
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
    if (!parsedAmount || parsedAmount <= 0) return;

    const splitProfiles = enableSplit ? payerOptions : payerOptions.filter((p: any) => p.id === paidBy);
    const splitAmount = enableSplit ? parsedAmount / (payerOptions.length || 1) : parsedAmount;

    const splits = splitProfiles.map((p: any) => ({
      profile_id: p.id,
      amount: splitAmount,
    }));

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
          split_mode: enableSplit ? "equal" : "equal",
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
        split_mode: enableSplit ? "equal" : "equal",
        splits,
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

  const KIND_OPTIONS: { id: QuickAddKind; label: string; icon: typeof DollarSign; color: string }[] = [
    { id: "transaction", label: "Transaction", icon: DollarSign, color: "text-rose-600 dark:text-rose-400" },
    { id: "task", label: "Task", icon: ListTodo, color: "text-primary" },
    { id: "note", label: "Note", icon: StickyNote, color: "text-amber-600 dark:text-amber-400" },
    { id: "event", label: "Event", icon: CalendarDays, color: "text-emerald-600 dark:text-emerald-400" },
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center p-0 sm:p-4 animate-fade-in cursor-pointer sm:cursor-default"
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
                  <CategorySelect
                    value={category}
                    onChange={setCategory}
                    type={type}
                    className="mt-1"
                  />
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
      </div>
    </div>
  );
}
