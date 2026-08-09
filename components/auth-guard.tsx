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
  pushFullWorkspaceToSupabase,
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
        let user = session?.user;

        const isDemoCookie = typeof window !== "undefined" && document.cookie.includes("foundry_demo_session=true");
        const currentLocalProfile = MockStore.getCurrentProfile();

        if (!user && isDemoCookie && currentLocalProfile) {
          user = { id: currentLocalProfile.id, email: currentLocalProfile.email } as any;
        }

        // Public routes do not require session check inside guard
        const isPublicRoute =
          pathname === "/login" ||
          pathname === "/join" ||
          pathname.startsWith("/auth/") ||
          pathname === "/manifest.webmanifest";

        if (!user && !isPublicRoute) {
          setIsAuthenticated(false);
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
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
          } else if (currentLocalProfile) {
            resolvedProfile = currentLocalProfile;
          }

          // Fetch organizations owned or joined by user (matching ID or Email)
          let userOrgs = MockStore.getOrganizationsForUser(user.id, resolvedProfile?.email || user.email);

          // If no local orgs for a real Supabase user, pull from Supabase (cross-browser join case)
          if (userOrgs.length === 0 && session?.user) {
            const remoteOrgs = await fetchUserOrgsFromSupabase(user.id);
            for (const { org, role } of remoteOrgs) {
              MockStore.addOrgFromInvite(org.id, org.name, org.currency || "INR", user.id, resolvedProfile?.name || "", resolvedProfile?.email || user.email || "", role);
            }
            userOrgs = MockStore.getOrganizationsForUser(user.id, resolvedProfile?.email || user.email);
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

            // Sync members, projects, and transactions from/to Supabase
            const localMembers = MockStore.getOrgMembers(effectiveOrgId);
            const localProjects = MockStore.getProjects(effectiveOrgId, true);
            const localTxs = MockStore.getTransactions(effectiveOrgId);

            await pushFullWorkspaceToSupabase(effectiveOrgId, localMembers, localProjects, localTxs);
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
