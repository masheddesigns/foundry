"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useOffline } from "@/hooks/use-offline";
import { useTheme } from "@/components/theme-provider";
import { OrgSwitcher } from "@/components/org-switcher";
import { Search, WifiOff, Sparkles, Sun, Moon } from "lucide-react";
import Image from "next/image";
import { MockStore } from "@/lib/mock-store";

interface NavbarProps {
  onOpenCommand: () => void;
}

export function Navbar({ onOpenCommand }: NavbarProps) {
  const isOffline = useOffline();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    async function loadProfile() {
      const { getCurrentSession, resolveUserProfile } = await import("@/lib/supabase-client");
      const session = await getCurrentSession();
      if (session?.user) {
        const res = await resolveUserProfile(session.user);
        setProfile(res);
      } else {
        setProfile(MockStore.getCurrentProfile());
      }
    }
    loadProfile();
  }, []);

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const avatarUrl = profile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.id || "foundry"}`;
  const userName = profile?.name || "User Profile";

  return (
    <header className="sticky top-0 z-30 w-full glass-card border-b px-4 py-2.5" suppressHydrationWarning>
      <div className="mx-auto flex max-w-5xl items-center justify-between" suppressHydrationWarning>
        {/* Brand & Org Switcher */}
        <div className="flex items-center gap-2 sm:gap-3" suppressHydrationWarning>
          <Link href="/" className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 font-bold text-white shadow-md shadow-blue-500/25 shrink-0">
            <Sparkles className="h-4 w-4" />
          </Link>

          <div className="flex items-center gap-2" suppressHydrationWarning>
            <Link href="/" className="hidden xs:inline text-base font-bold tracking-tight text-foreground hover:opacity-90 transition-opacity">
              Foundry
            </Link>
            {/* Multi-Tenant Organization Switcher */}
            <OrgSwitcher />
          </div>
        </div>

        {/* Search, Quick Theme Toggle & User Avatar Link */}
        <div className="flex items-center gap-2" suppressHydrationWarning>
          {isOffline && (
            <div className="flex items-center gap-1 rounded-lg bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-500 border border-amber-500/20">
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">Offline</span>
            </div>
          )}

          <button
            onClick={onOpenCommand}
            className="flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground border border-border transition-colors shadow-sm"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Search...</span>
            <kbd className="hidden rounded bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground border border-border sm:inline">
              ⌘K
            </kbd>
          </button>

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-muted border border-border text-muted-foreground hover:text-foreground transition-all shadow-sm"
            title="Toggle theme"
          >
            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-amber-500" />
            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-sky-400" />
            <span className="sr-only">Toggle theme</span>
          </button>

          {/* User Avatar Button -> Opens Full-Screen Settings Page */}
          <Link
            href="/settings"
            className="relative h-8 w-8 overflow-hidden rounded-full ring-2 ring-primary/30 hover:ring-primary transition-all shrink-0 focus:outline-none bg-surface-muted"
            title={userName}
          >
            <Image
              src={avatarUrl}
              alt={userName}
              fill
              unoptimized
              sizes="32px"
              className="object-cover"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}
