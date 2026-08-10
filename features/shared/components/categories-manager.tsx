"use client";

import { useState } from "react";
import {
  Tag,
  Plus,
  Check,
  Trash2,
  Pencil,
  Loader2,
  X,
} from "lucide-react";
import { TransactionType } from "@/types";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useOrg } from "@/components/org-context";
import {
  useCategories,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "@/features/shared/hooks/use-org-data";

const TYPE_LABELS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "funding", label: "Funding" },
  { value: "transfer", label: "Transfer" },
];

const DEFAULT_ICONS = ["☁️", "💻", "⚖️", "📣", "✈️", "🍔", "📌", "💵", "💰", "💳", "🚀", "💸", "🏆", "🔄", "🧾", "🏠"];

export function CategoriesManager() {
  const { currentRole } = useOrg();
  const { data: categories = [], isLoading } = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const canEdit = currentRole !== "viewer";
  const canDelete = currentRole === "owner" || currentRole === "admin";

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [icon, setIcon] = useState("🧾");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingIcon, setEditingIcon] = useState("");

  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  const resetForm = () => {
    setName("");
    setType("expense");
    setIcon("🧾");
    setDescription("");
    setFormError("");
    setShowAdd(false);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setFormError("");
    try {
      await createCategory.mutateAsync({ name: name.trim(), type, icon, description: description.trim() || undefined });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create category.");
    }
  };

  const handleEditStart = (id: string, currentName: string, currentIcon: string) => {
    setEditingId(id);
    setEditingName(currentName);
    setEditingIcon(currentIcon);
  };

  const handleEditSave = async () => {
    if (!editingId || !editingName.trim()) return;
    try {
      await updateCategory.mutateAsync({
        categoryId: editingId,
        input: { name: editingName.trim(), icon: editingIcon.trim() || undefined },
      });
      setEditingId(null);
    } catch {
      // surfaced by mutation state if needed
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteCategory.mutateAsync(deleting.id);
    } catch {
      // surfaced by mutation state if needed
    }
    setDeleting(null);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="glass-card rounded-2xl p-5 border border-border space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
              <Tag className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Transaction Categories</h3>
              <p className="text-xs text-muted-foreground">
                Org-scoped categories shared across the team in the Quick Add flow.
              </p>
            </div>
          </div>
          {canEdit && !showAdd && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all"
            >
              <Plus className="h-4 w-4" /> New Category
            </button>
          )}
        </div>

        {showAdd && (
          <form onSubmit={handleAdd} className="rounded-2xl bg-surface-muted p-4 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-foreground uppercase tracking-wider">Add Category</div>
              <button type="button" onClick={resetForm} className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Client Entertainment"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as TransactionType)}
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
                >
                  {TYPE_LABELS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Icon</label>
                <input
                  type="text"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  maxLength={4}
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                />
                <div className="flex flex-wrap gap-1 pt-1.5">
                  {DEFAULT_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setIcon(ic)}
                      className={`h-7 w-7 rounded-lg border text-sm transition-all ${icon === ic ? "bg-primary/20 border-primary" : "bg-surface border-border hover:border-primary"}`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Optional: what is this used for?"
                  className="w-full rounded-xl bg-surface border border-border p-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none resize-none"
                />
              </div>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={createCategory.isPending}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow hover:bg-blue-600 transition-all disabled:opacity-60"
            >
              {createCategory.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Create Category
            </button>
          </form>
        )}
      </div>

      <div className="glass-card rounded-2xl p-5 border border-border space-y-5">
        {isLoading && categories.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading categories…
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-xl bg-surface-muted p-6 text-center text-xs text-muted-foreground border border-border">
            No categories yet. Create your first category above.
          </div>
        ) : (
          TYPE_LABELS.map((group) => {
            const items = categories.filter((c) => c.type === group.value);
            if (items.length === 0) return null;
            return (
              <div key={group.value} className="space-y-2">
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{group.label} ({items.length})</div>
                <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-surface">
                  {items.map((c) => {
                    const isEditing = editingId === c.id;
                    return (
                      <div key={c.id} className="flex items-center justify-between gap-2 p-3 min-w-0">
                        {isEditing && canEdit ? (
                          <div className="flex flex-1 items-center gap-2 min-w-0">
                            <input
                              type="text"
                              value={editingIcon}
                              onChange={(e) => setEditingIcon(e.target.value)}
                              maxLength={4}
                              className="w-12 shrink-0 rounded-lg bg-surface-muted border border-border p-1.5 text-center text-sm"
                            />
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void handleEditSave();
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              className="flex-1 min-w-0 rounded-lg bg-surface-muted border border-border p-1.5 text-xs font-bold text-foreground focus:border-primary focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleEditSave}
                              disabled={updateCategory.isPending}
                              className="shrink-0 rounded-lg bg-primary px-2 py-1.5 text-[11px] font-bold text-primary-foreground"
                            >
                              {updateCategory.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="shrink-0 rounded-lg bg-surface-muted border border-border p-1.5 text-muted-foreground hover:text-foreground"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-base shrink-0">{c.icon || "🧾"}</span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-foreground truncate">{c.name}</div>
                                {c.description && <div className="text-[11px] text-muted-foreground truncate">{c.description}</div>}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleEditStart(c.id, c.name, c.icon || "")}
                                  className="rounded-lg bg-surface-muted border border-border p-1.5 text-muted-foreground hover:text-foreground"
                                  title="Edit category"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleting({ id: c.id, name: c.name })}
                                  className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                                  title="Delete category"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {!canEdit && (
        <div className="rounded-xl bg-surface-muted p-3 text-xs text-muted-foreground border border-border font-medium">
          Viewers can see categories but cannot create, edit, or delete them.
        </div>
      )}

      <ConfirmDialog
        isOpen={deleting !== null}
        title={`Delete "${deleting?.name}"?`}
        description={
          <div>
            <p className="text-rose-600 dark:text-rose-400 font-bold">This will remove the category from the shared org list.</p>
            <p className="mt-1">Existing transactions that used this category keep their category name; it just won't appear in the Quick Add dropdown anymore.</p>
          </div>
        }
        confirmLabel="Delete Category"
        variant="destructive"
        isLoading={deleteCategory.isPending}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
