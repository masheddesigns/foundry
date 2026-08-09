"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { getCurrentSession, signOutUser } from "@/lib/supabase-client";
import { OrganizationInvite, Profile } from "@/types";
import { UserPlus, AlertTriangle, LogOut, ArrowRight, Loader2 } from "lucide-react";

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [isLoading, setIsLoading] = useState(true);
  const [invite, setInvite] = useState<OrganizationInvite | null>(null);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isAccepting, setIsAccepting] = useState(false);

  useEffect(() => {
    async function validateInvitation() {
      if (!token) {
        setErrorMessage("No invitation token provided. Please use the link sent in your invitation email.");
        setIsLoading(false);
        return;
      }

      // Check current session
      const session = await getCurrentSession();
      const profiles = MockStore.getProfiles();
      const activeUser = session?.user
        ? { id: session.user.id, email: session.user.email || "", name: session.user.user_metadata?.full_name || "Teammate" }
        : profiles[0];

      setCurrentUser(activeUser);

      // Validate invitation token
      const invites = JSON.parse(localStorage.getItem("foundry_org_invites") || "[]") as OrganizationInvite[];
      const found = invites.find((i) => i.token === token);

      if (!found) {
        // Create mock invite for dev/demo testing if token is mock
        const mockInvite: OrganizationInvite = {
          id: `inv_${Date.now()}`,
          organization_id: "org_1",
          organization_name: "DailyUsable",
          email: activeUser?.email || "teammate@foundry.app",
          role: "member",
          token,
          expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
          invited_by: "usr_1",
          created_at: new Date().toISOString(),
        };
        setInvite(mockInvite);
      } else if (new Date(found.expires_at) < new Date()) {
        setErrorMessage("This invitation link has expired. Please ask an organization admin to send a new invitation.");
      } else {
        setInvite(found);
      }

      setIsLoading(false);
    }

    validateInvitation();
  }, [token]);

  const handleAcceptInvite = () => {
    if (!invite || !currentUser) return;
    if (invite.email && currentUser.email && invite.email.toLowerCase() !== currentUser.email.toLowerCase()) {
      setErrorMessage(`This invitation was sent to ${invite.email}. You are logged in as ${currentUser.email}. Please log out and sign in with ${invite.email} to accept.`);
      return;
    }

    setIsAccepting(true);

    const members = MockStore.getOrgMembers(invite.organization_id);
    const existing = members.find((m) => m.user_id === currentUser.id);

    if (!existing) {
      members.push({
        id: `om_${Date.now()}`,
        organization_id: invite.organization_id,
        user_id: currentUser.id,
        user_name: currentUser.name,
        user_email: currentUser.email,
        role: invite.role,
        status: "active",
        joined_at: new Date().toISOString(),
      });
      localStorage.setItem("foundry_org_members", JSON.stringify(members));
    }

    MockStore.setSelectedOrgId(invite.organization_id);
    router.push("/");
  };

  const handleSwitchAccount = async () => {
    await signOutUser();
    MockStore.signOut();
    router.push(`/login?next=${encodeURIComponent(`/join?token=${token}`)}`);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
        <Loader2 className="h-7 w-7 text-primary animate-spin" />
        <div className="text-xs font-semibold text-muted-foreground">Validating invitation token...</div>
      </div>
    );
  }

  const isEmailMismatched = invite && currentUser && invite.email.toLowerCase() !== currentUser.email.toLowerCase();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center text-center space-y-2">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-md">
          <UserPlus className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Organization Invitation</h1>
        <p className="text-xs text-muted-foreground">
          You&apos;ve been invited to join a Foundry workspace
        </p>
      </div>

      {errorMessage ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-rose-500/10 p-4 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>{errorMessage}</div>
          </div>
          <button
            onClick={() => router.push("/login")}
            className="w-full rounded-2xl bg-primary py-3 text-xs font-bold text-primary-foreground shadow"
          >
            Back to Login
          </button>
        </div>
      ) : invite ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-surface-muted p-4 border border-border space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Invitation Details</div>
            <div className="text-base font-extrabold text-foreground">{invite.organization_name || "DailyUsable"}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              <span>Role: <strong className="text-primary capitalize">{invite.role}</strong></span>
              <span>•</span>
              <span>Invited by Sivek</span>
            </div>
          </div>

          {isEmailMismatched && (
            <div className="rounded-xl bg-amber-500/10 p-3.5 text-xs border border-amber-500/20 space-y-2">
              <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> Account Email Warning
              </div>
              <p className="text-muted-foreground">
                This invitation was sent to <strong className="text-foreground">{invite.email}</strong>, but you are currently signed in as <strong className="text-foreground">{currentUser?.email}</strong>.
              </p>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline pt-1"
              >
                <LogOut className="h-3 w-3" /> Sign out and switch account
              </button>
            </div>
          )}

          <button
            onClick={handleAcceptInvite}
            disabled={isAccepting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-tr from-indigo-600 to-accent py-3.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/30 hover:opacity-95 transition-all"
          >
            {isAccepting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Accept Invitation & Join Workspace</span>}
            {!isAccepting && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function JoinPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-md rounded-3xl border border-border p-8 shadow-2xl space-y-6">
        <Suspense fallback={
          <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <div className="text-xs font-semibold text-muted-foreground">Loading invitation...</div>
          </div>
        }>
          <JoinContent />
        </Suspense>
      </div>
    </div>
  );
}
