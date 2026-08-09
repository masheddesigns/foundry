"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { getCurrentSession, resolveUserProfile } from "@/lib/supabase-client";
import {
  fetchUserOrgsFromSupabase,
  fetchAndMergeOrgMembers,
  fetchAndMergeProjects,
  fetchAndMergeTransactions,
  pushOrgCreationToSupabase,
  autoAcceptPendingInvitesForEmail,
} from "@/lib/supabase-sync";
import { ShieldCheck, Loader2 } from "lucide-react";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    async function checkAuth() {
      try {
        const session = await getCurrentSession();
        const user = session?.user;

        if (!user) {
          setIsAuthenticated(false);
          if (pathname !== "/login" && pathname !== "/join") {
            router.push(`/login?next=${encodeURIComponent(pathname)}`);
          }
          return;
        }

        if (user) {
          setIsAuthenticated(true);

          let resolvedProfile = null;
          if (session?.user) {
            resolvedProfile = await resolveUserProfile(session.user);
            if (resolvedProfile) {
              MockStore.setCurrentProfile(resolvedProfile);
            }
          }

          // 0. Auto-accept any pending invitations created for this user's email address
          const userEmail = resolvedProfile?.email || user.email;
          if (userEmail) {
            await autoAcceptPendingInvitesForEmail(userEmail);
          }

          // 1. Fetch remote user organizations from Supabase to guarantee server truth & evict removed members
          const remoteOrgs = await fetchUserOrgsFromSupabase(user.id);
          for (const { org, role } of remoteOrgs) {
            MockStore.addOrgFromInvite(org.id, org.name, org.currency || "INR", user.id, resolvedProfile?.name || "", resolvedProfile?.email || user.email || "", role);
          }

          let userOrgs = MockStore.getOrganizationsForUser(user.id, resolvedProfile?.email || user.email);

          // Evict any local orgs where the user is no longer a remote member in Supabase
          if (remoteOrgs.length > 0) {
            userOrgs = userOrgs.filter((lo) => remoteOrgs.some((ro) => ro.org.id === lo.id));
          }

          if (userOrgs.length === 0) {
            // ZERO ORGANIZATIONS -> Must land on /onboarding
            MockStore.setActiveOrganization(null);
            if (pathname !== "/onboarding" && pathname !== "/join") {
              router.push("/onboarding");
              return;
            }
          } else {
            // Validate stored activeOrgId against user's actual memberships
            const activeOrgId = MockStore.getSelectedOrgId() || userOrgs[0].id;
            const isValidMember = userOrgs.some((o) => o.id === activeOrgId);

            const effectiveOrgId = isValidMember ? activeOrgId : userOrgs[0].id;
            if (!isValidMember) {
              MockStore.setActiveOrganization(effectiveOrgId);
            }

            const currentOrg = userOrgs.find((o) => o.id === effectiveOrgId) || userOrgs[0];
            if (resolvedProfile && currentOrg) {
              await pushOrgCreationToSupabase(currentOrg, resolvedProfile.id, resolvedProfile.name, resolvedProfile.email, resolvedProfile.avatar || "");
            }

            // Sync members, projects, and transactions down from Supabase
            await Promise.all([
              fetchAndMergeOrgMembers(effectiveOrgId),
              fetchAndMergeProjects(effectiveOrgId),
              fetchAndMergeTransactions(effectiveOrgId),
            ]);
          }
        }
      } catch (err) {
        console.error("Auth guard error:", err);
      } finally {
        setIsLoading(false);
      }
    }

    checkAuth();
  }, [pathname, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground p-4">
        <div className="glass-card rounded-3xl p-8 border border-border shadow-2xl flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 animate-pulse">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Foundry</h2>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Validating session & workspace security...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
