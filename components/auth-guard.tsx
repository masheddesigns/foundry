"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getCurrentSession } from "@/lib/supabase-client";
import { getMyOrganizations, type OrgMembership } from "@/lib/data";
import { OrgProvider } from "./org-context";
import { ShieldCheck, Loader2 } from "lucide-react";

// Thin session gate for the dashboard tree. Loads the session user's
// memberships once and wraps children in OrgProvider. Unauthenticated users
// are redirected to /login with a `next` param; a user with zero organizations
// is sent to /onboarding. No mock data, no invite auto-accept, no re-push.
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(true);
  const [memberships, setMemberships] = useState<OrgMembership[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const session = await getCurrentSession();
        const user = session?.user;
        if (!user) {
          if (!cancelled) router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }

        const orgs = await getMyOrganizations(user.id);
        if (!cancelled) {
          setMemberships(orgs);
          if (orgs.length === 0 && pathname !== "/onboarding") {
            router.push("/onboarding");
            return;
          }
        }
      } catch (err) {
        console.error("Auth guard error:", err);
        if (!cancelled) router.push(`/login?next=${encodeURIComponent(pathname)}`);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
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
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your workspace...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <OrgProvider memberships={memberships}>{children}</OrgProvider>;
}
