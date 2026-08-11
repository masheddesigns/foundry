"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithGoogle, supabase } from "@/lib/supabase-client";
import { ShieldCheck, AlertCircle, Loader2, UserPlus, Sparkles } from "lucide-react";
import Link from "next/link";
import { APP_VERSION } from "@/lib/version";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (session && !session.expires_at) {
        setIsChecking(false);
        return;
      }
      const isExpired = session?.expires_at ? new Date(session.expires_at) < new Date() : false;
      if (session && !isExpired) {
        router.push(nextUrl);
        return;
      }
      if (session && isExpired) {
        supabase.auth.signOut();
      }
      setIsChecking(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: string, session: any) => {
      if (event === "SIGNED_IN" && session) {
        router.push(nextUrl);
      }
    });

    return () => { cancelled = true; subscription.unsubscribe(); };
  }, [nextUrl, router]);

  if (isChecking) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
        <Loader2 className="h-7 w-7 text-primary animate-spin" />
        <div className="text-xs font-semibold text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const { error } = await signInWithGoogle(nextUrl);
      if (error) setErrorMessage(error.message || "Google login failed.");
    } catch {
      setErrorMessage("Google OAuth unavailable. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center text-center space-y-2">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-md">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Welcome to Foundry</h1>
        <p className="text-xs text-muted-foreground max-w-xs">
          Your workspace for finance, projects and co-founder planning
        </p>
      </div>

      {errorMessage && (
        <div className="rounded-xl bg-rose-500/10 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center gap-2 animate-fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Primary Google Login Button */}
      <div className="space-y-4 pt-2">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isLoading}
          className="flex w-full items-center justify-center gap-3 rounded-2xl bg-primary py-3.5 px-4 text-xs font-bold text-primary-foreground shadow-lg hover:bg-blue-600 transition-all disabled:opacity-50"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <svg className="h-4 w-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        {/* Join with Invite Link */}
        <div className="text-center space-y-1.5 pt-1">
          <p className="text-xs text-muted-foreground">Have a team invitation code or link?</p>
          <Link
            href={nextUrl !== "/" ? `/join?next=${encodeURIComponent(nextUrl)}` : "/join"}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Join a workspace</span>
          </Link>
        </div>
      </div>

      <div className="text-center text-[11px] text-muted-foreground border-t border-border pt-4">
        By continuing, you agree to Foundry&apos;s privacy and security terms.
      </div>

      <div className="text-center text-[10px] text-muted-foreground/50">
        Foundry {APP_VERSION}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4 animate-fade-in" suppressHydrationWarning>
      <div className="glass-card w-full max-w-md rounded-3xl border border-border p-8 shadow-2xl space-y-6">
        <Suspense fallback={
          <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <div className="text-xs font-semibold text-muted-foreground">Loading login...</div>
          </div>
        }>
          <LoginContent />
        </Suspense>
      </div>
    </div>
  );
}
