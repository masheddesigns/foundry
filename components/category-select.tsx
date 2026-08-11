"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { TransactionType } from "@/types";
import { useCategories, useCreateCategory } from "@/features/shared/hooks/use-org-data";

interface CategorySelectProps {
  value: string;
  onChange: (name: string) => void;
  type?: TransactionType | "all";
  className?: string;
  disabled?: boolean;
}

export function CategorySelect({ value, onChange, type = "all", className, disabled }: CategorySelectProps) {
  const { data: categories = [], isLoading } = useCategories();
  const createCategory = useCreateCategory();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [addError, setAddError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(
    () => categories.filter((c) => type === "all" || c.type === type),
    [categories, type]
  );

  const options = filtered.map((c) => c.name);
  const hasCurrent = !!value && options.includes(value);
  // Preserve legacy/free-text categories that aren't in the org list yet so
  // editing an existing transaction never silently drops its category.
  if (value && !hasCurrent) {
    options.unshift(value);
  }

  const handleAdd = async () => {
    const name = draft.trim();
    if (!name) return;
    setAddError("");
    try {
      const created = await createCategory.mutateAsync({
        name,
        type: type === "all" ? "expense" : type,
      });
      onChange(created.name);
      setDraft("");
      setAdding(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Failed to create category.");
    }
  };

  if (adding) {
    return (
      <div className={`space-y-1.5 ${className ?? ""}`}>
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleAdd();
              }
              if (e.key === "Escape") {
                setAdding(false);
                setDraft("");
                setAddError("");
              }
            }}
            placeholder="New category name"
            autoFocus
            className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={createCategory.isPending || !draft.trim()}
            className="shrink-0 rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all disabled:opacity-50 flex items-center gap-1"
          >
            {createCategory.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setDraft("");
              setAddError("");
            }}
            className="shrink-0 rounded-xl bg-surface-muted border border-border p-2.5 text-muted-foreground hover:text-foreground transition-all"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {addError && (
          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{addError}</p>
        )}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-1.5 ${className ?? ""}`}>
      <select
        value={value}
        onChange={(e) => {
          if (e.target.value === "__add__") {
            setAdding(true);
            return;
          }
          onChange(e.target.value);
        }}
        disabled={disabled}
        className="flex-1 rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-60"
      >
        {isLoading && !options.length ? (
          <option value="">Loading categories…</option>
        ) : (
          <>
            {!value && <option value="">Select category</option>}
            {options.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value="__add__">＋ Add new category…</option>
          </>
        )}
      </select>
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="shrink-0 flex h-9 w-9 items-center justify-center rounded-xl bg-surface border border-border text-muted-foreground hover:text-primary hover:border-primary transition-all"
        title="Add new category"
        aria-label="Add new category"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
