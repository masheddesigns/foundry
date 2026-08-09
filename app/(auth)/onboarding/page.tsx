"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { Building, Plus, KeyRound, ArrowRight, Check } from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"create" | "join">("create");

  const [orgName, setOrgName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [description, setDescription] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setIsSubmitting(true);

    try {
      const { getCurrentSession, resolveUserProfile } = await import("@/lib/supabase-client");
      const { pushOrgCreationToSupabase } = await import("@/lib/supabase-sync");

      const session = await getCurrentSession();
      const user = session?.user;
      const profile = user ? await resolveUserProfile(user) : MockStore.getCurrentProfile();

      const creatorId = profile?.id || user?.id || "";
      const creatorName = profile?.name || "Founder Owner";
      const creatorEmail = profile?.email || user?.email || "";
      const creatorAvatar = profile?.avatar || "";

      const newOrg = MockStore.addOrganization(orgName.trim(), description.trim(), creatorId, currency);
      if (newOrg) {
        MockStore.setSelectedOrgId(newOrg.id);
        await pushOrgCreationToSupabase(newOrg, creatorId, creatorName, creatorEmail, creatorAvatar);
        router.push("/");
      }
    } catch {
      const newOrg = MockStore.addOrganization(orgName.trim(), description.trim(), "", currency);
      if (newOrg) {
        MockStore.setSelectedOrgId(newOrg.id);
        router.push("/");
      }
    }
  };

  const handleJoinToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    router.push(`/join?token=${encodeURIComponent(tokenInput.trim())}`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-md rounded-3xl border border-border p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-md">
            <Building className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Welcome to Foundry</h1>
          <p className="text-xs text-muted-foreground">
            Create your product workspace or join an existing venture team
          </p>
        </div>

        {/* Tab Selection */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-border">
          <button
            type="button"
            onClick={() => setActiveTab("create")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all ${
              activeTab === "create" ? "bg-surface text-foreground shadow border border-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Plus className="h-3.5 w-3.5" /> Create Workspace
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("join")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all ${
              activeTab === "join" ? "bg-surface text-foreground shadow border border-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" /> Join with Token
          </button>
        </div>

        {activeTab === "create" ? (
          <form onSubmit={handleCreateOrg} className="space-y-4 animate-fade-in">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Organization / Venture Name</label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. DailyUsable"
                className="mt-1 w-full rounded-2xl bg-surface border border-border p-3 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
                autoFocus
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Primary Operating Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 w-full rounded-2xl bg-surface border border-border p-3 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="INR">INR ₹ (Indian Rupee)</option>
                <option value="USD">USD $ (US Dollar)</option>
                <option value="EUR">EUR € (Euro)</option>
                <option value="GBP">GBP £ (British Pound)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">Description (Optional)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Product venture ledger & planning"
                className="mt-1 w-full rounded-2xl bg-surface border border-border p-3 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all"
            >
              <Check className="h-4 w-4 stroke-[3]" /> Create Workspace & Continue
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoinToken} className="space-y-4 animate-fade-in">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Invitation Token / Link Code</label>
              <input
                type="text"
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste invitation token (e.g. tok_abc123)"
                className="mt-1 w-full rounded-2xl bg-surface border border-border p-3 text-xs text-foreground placeholder-muted-foreground focus:border-primary focus:outline-none font-mono"
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all"
            >
              <span>Validate & Join Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
