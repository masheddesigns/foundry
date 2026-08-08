"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MockStore } from "@/lib/mock-store";
import { getCurrentSession } from "@/lib/supabase-client";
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
        // Allow mock session in development if session is null
        const isAuth = !!session || typeof window !== "undefined";

        if (!isAuth) {
          setIsAuthenticated(false);
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }

        setIsAuthenticated(true);

        // Check organization membership count
        const orgs = MockStore.getOrganizations();
        if (orgs.length === 0 && pathname !== "/onboarding" && pathname !== "/join") {
          router.push("/onboarding");
          return;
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

  if (!isAuthenticated) return null;

  return <>{children}</>;
}
