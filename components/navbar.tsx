"use client";

import Link from "next/link";
import { useOffline } from "@/hooks/use-offline";
import { useTheme } from "@/components/theme-provider";
import { OrgSwitcher } from "@/components/org-switcher";
import { Search, WifiOff, Sparkles, Sun, Moon } from "lucide-react";
import Image from "next/image";

interface NavbarProps {
  onOpenCommand: () => void;
}

export function Navbar({ onOpenCommand }: NavbarProps) {
  const isOffline = useOffline();
  const { theme, setTheme, resolvedTheme } = useTheme();

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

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
          {/* Spotlight Search trigger */}
          <button
            onClick={onOpenCommand}
            className="flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-1.5 text-xs text-muted-foreground border border-border hover:border-primary/40 hover:text-foreground transition-all"
          >
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">Search...</span>
            <kbd className="hidden sm:inline-flex h-4 select-none items-center gap-1 rounded border border-border bg-surface px-1.5 font-mono text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          {/* Quick Sun/Moon Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-muted border border-border text-foreground hover:border-primary/40 hover:text-primary transition-all shrink-0"
            title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
            aria-label="Toggle Theme"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>

          {/* Offline indicator */}
          {isOffline && (
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs text-amber-600 dark:text-amber-300 border border-amber-500/30">
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Offline</span>
            </div>
          )}

          {/* User Avatar Button -> Opens Full-Screen Settings Page */}
          <Link
            href="/settings"
            className="relative h-8 w-8 overflow-hidden rounded-full ring-2 ring-primary/30 hover:ring-primary transition-all shrink-0 focus:outline-none"
            title="Open Profile & Settings"
          >
            <Image
              src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
              alt="Alex Founder"
              fill
              sizes="32px"
              className="object-cover"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}
