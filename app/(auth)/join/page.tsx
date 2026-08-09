"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { getCurrentSession, signInWithGoogle, resolveUserProfile } from "@/lib/supabase-client";
import { OrganizationInvite, Profile } from "@/types";
import { UserPlus, ShieldCheck, AlertCircle, Loader2, CheckCircle2 } from "lucide-react";

function decodeInviteToken(token: string): { orgId: string; role: string; expiresAt: string } | null {
  try {
    const parts = token.split("-");
    if (parts.length >= 3 && parts[0] === "FOUND") {
      const payloadPart = parts.slice(2).join("-");
      const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/").replace(/~/g, "=");
      const decoded = JSON.parse(atob(base64));
      if (decoded.orgId && decoded.role && decoded.expiresAt) return decoded;
    }
  } catch {}
  return null;
}

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [isLoading, setIsLoading] = useState(true);
  const [invite, setInvite] = useState<OrganizationInvite | null>(null);
  const [orgName, setOrgName] = useState<string>("Foundry Workspace");
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [joinedSuccess, setJoinedSuccess] = useState(false);

  useEffect(() => {
    async function validateTokenAndSession() {
      if (!token) {
        setErrorMessage("No invitation token provided. Please check the invite link sent to you.");
        setIsLoading(false);
        return;
      }

      const session = await getCurrentSession();
      const user = session?.user;

      const isDemoCookie = typeof window !== "undefined" && document.cookie.includes("foundry_demo_session=true");
      const localProfile = MockStore.getCurrentProfile();

      if (!user && isDemoCookie && localProfile) {
        setCurrentUser(localProfile);
      } else if (user) {
        const resolvedProfile = await resolveUserProfile(user);
        if (resolvedProfile) setCurrentUser(resolvedProfile);
      }

      // 1. Decode org metadata from the token itself (cross-browser)
      const decoded = decodeInviteToken(token);
      if (decoded) {
        if (new Date(decoded.expiresAt) < new Date()) {
          setErrorMessage("This invitation link has expired. Please ask an admin to generate a new invite link.");
          setIsLoading(false);
          return;
        }
        const orgs = MockStore.getOrganizations();
        const targetOrg = orgs.find((o) => o.id === decoded.orgId);
        if (targetOrg) setOrgName(targetOrg.name);

        const syntheticInvite: OrganizationInvite = {
          id: `inv_${token}`,
          organization_id: decoded.orgId,
          email: "",
          role: decoded.role as any,
          token,
          expires_at: decoded.expiresAt,
          invited_by: "",
          created_at: new Date().toISOString(),
        };
        setInvite(syntheticInvite);
        setIsLoading(false);
        return;
      }

      // 2. Fallback: check localStorage (same browser only)
      const stored = typeof window !== "undefined" ? localStorage.getItem("foundry_org_invites") : null;
      const invites: OrganizationInvite[] = stored ? JSON.parse(stored) : [];
      const found = invites.find((i) => i.token === token);

      if (!found) {
        setErrorMessage("This invitation link is invalid or was generated on another device. Please ask the workspace admin to generate a fresh invite link.");
      } else if (found.accepted_at) {
        setErrorMessage("This invitation link has already been used.");
      } else if (found.revoked_at) {
        setErrorMessage("This invitation link has been revoked by an organization administrator.");
      } else if (new Date(found.expires_at) < new Date()) {
        setErrorMessage("This invitation link has expired. Please ask an admin to generate a new invite link.");
      } else {
        setInvite(found);
        const orgs = MockStore.getOrganizations();
        const targetOrg = orgs.find((o) => o.id === found.organization_id);
        if (targetOrg) setOrgName(targetOrg.name);
      }

      setIsLoading(false);
    }

    validateTokenAndSession();
  }, [token]);

  const handleJoinWithGoogle = async () => {
    if (!token) return;
    setIsJoining(true);
    try {
      await signInWithGoogle(`/join?token=${encodeURIComponent(token)}`);
    } catch {
      setErrorMessage("Google OAuth failed. Please try again.");
      setIsJoining(false);
    }
  };

  const handleInstantDemoJoin = () => {
    if (!invite) return;
    setIsJoining(true);
    document.cookie = "foundry_demo_session=true; path=/; max-age=604800";
    const demoProfile = {
      id: `usr_demo_${Date.now()}`,
      name: "New Member",
      email: `member${Date.now()}@foundry.app`,
      avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=member",
    };
    MockStore.setCurrentProfile(demoProfile as any);
    const members = MockStore.getOrgMembers(invite.organization_id);
    if (!members.some((m) => m.user_id === demoProfile.id)) {
      members.push({
        id: `om_${Date.now()}`,
        organization_id: invite.organization_id,
        user_id: demoProfile.id,
        user_name: demoProfile.name,
        user_email: demoProfile.email,
        role: invite.role === "owner" ? "member" : invite.role,
        status: "active",
        joined_at: new Date().toISOString(),
      });
      localStorage.setItem("foundry_org_members", JSON.stringify(members));
    }
    MockStore.setSelectedOrgId(invite.organization_id);
    setJoinedSuccess(true);
    setTimeout(() => { window.location.href = "/"; }, 800);
  };

  const handleAcceptInvite = async () => {
    if (!invite || !currentUser) return;
    setIsJoining(true);
    try {
      const members = MockStore.getOrgMembers(invite.organization_id);
      if (!members.some((m) => m.user_id === currentUser.id)) {
        members.push({
          id: `om_${Date.now()}`,
          organization_id: invite.organization_id,
          user_id: currentUser.id,
          user_name: currentUser.name,
          user_email: currentUser.email,
          role: invite.role === "owner" ? "member" : invite.role,
          status: "active",
          joined_at: new Date().toISOString(),
        });
        localStorage.setItem("foundry_org_members", JSON.stringify(members));
      }
      const stored = localStorage.getItem("foundry_org_invites");
      if (stored) {
        const invites: OrganizationInvite[] = JSON.parse(stored);
        const updated = invites.map((i) =>
          i.token === invite.token ? { ...i, accepted_at: new Date().toISOString() } : i
        );
        localStorage.setItem("foundry_org_invites", JSON.stringify(updated));
      }
      MockStore.setSelectedOrgId(invite.organization_id);
      setJoinedSuccess(true);
      setTimeout(() => { window.location.href = "/"; }, 800);
    } catch {
      setErrorMessage("Failed to join workspace. Please try again.");
      setIsJoining(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
        <Loader2 className="h-7 w-7 text-primary animate-spin" />
        <div className="text-xs font-semibold text-muted-foreground">Validating invitation token...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center text-center space-y-2">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent border border-accent/20 shadow-md">
          <UserPlus className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Workspace Invitation</h1>
        <p className="text-xs text-muted-foreground">
          You&apos;ve been invited to join <span className="font-bold text-foreground">{orgName}</span>
        </p>
      </div>

      {errorMessage && (
        <div className="rounded-xl bg-rose-500/10 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center gap-2 animate-fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {joinedSuccess && (
        <div className="rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Joined workspace! Opening dashboard...</span>
        </div>
      )}

      {!errorMessage && invite && (
        <div className="space-y-4 pt-2">
          {currentUser ? (
            <div className="space-y-3">
              <div className="glass-card rounded-2xl p-4 border border-border text-center space-y-1">
                <span className="text-[11px] text-muted-foreground">Logged in as</span>
                <div className="text-xs font-bold text-foreground">{currentUser.name} ({currentUser.email})</div>
              </div>
              <button
                type="button"
                onClick={handleAcceptInvite}
                disabled={isJoining}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 px-4 text-xs font-bold text-accent-foreground shadow-lg hover:bg-indigo-600 transition-all disabled:opacity-50"
              >
                {isJoining ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Join {orgName}</span>}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleJoinWithGoogle}
                disabled={isJoining}
                className="flex w-full items-center justify-center gap-3 rounded-2xl bg-primary py-3.5 px-4 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all disabled:opacity-50"
              >
                {isJoining ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <svg className="h-4 w-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Continue with Google to Join</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <div className="flex-1 h-px bg-border" />OR<div className="flex-1 h-px bg-border" />
              </div>

              <button
                type="button"
                onClick={handleInstantDemoJoin}
                disabled={isJoining}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-surface-muted py-3 px-4 text-xs font-bold text-foreground border border-border hover:bg-surface transition-all disabled:opacity-50"
              >
                {isJoining
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <><ShieldCheck className="h-4 w-4 text-emerald-500" /><span>Instant Local Demo Join</span></>}
              </button>
            </div>
          )}
        </div>
      )}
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
