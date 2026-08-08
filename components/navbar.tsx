"use client";

import { useOffline } from "@/hooks/use-offline";
import { Search, WifiOff, Sparkles } from "lucide-react";
import Image from "next/image";

interface NavbarProps {
  onOpenCommand: () => void;
}

export function Navbar({ onOpenCommand }: NavbarProps) {
  const isOffline = useOffline();

  return (
    <header className="sticky top-0 z-30 w-full glass-card border-b border-white/10 px-4 py-3">
      <div className="mx-auto flex max-w-5xl items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 font-bold text-white shadow-lg shadow-blue-500/25">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white flex items-center gap-1.5">
              Foundry
              <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-400 border border-blue-500/30">
                v1
              </span>
            </h1>
          </div>
        </div>

        {/* Search & Actions */}
        <div className="flex items-center gap-2">
          {/* Spotlight Search trigger */}
          <button
            onClick={onOpenCommand}
            className="flex items-center gap-2 rounded-xl bg-slate-900/80 px-3 py-1.5 text-xs text-slate-400 border border-white/10 hover:border-blue-500/40 hover:text-slate-200 transition-all"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">Search...</span>
            <kbd className="hidden sm:inline-flex h-4 select-none items-center gap-1 rounded border border-white/10 bg-slate-800 px-1.5 font-mono text-[10px] text-slate-400">
              ⌘K
            </kbd>
          </button>

          {/* Offline indicator */}
          {isOffline && (
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs text-amber-300 border border-amber-500/30">
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Offline Mode</span>
            </div>
          )}

          {/* User Avatar */}
          <div className="relative h-8 w-8 overflow-hidden rounded-full ring-2 ring-blue-500/30">
            <Image
              src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
              alt="Alex Founder"
              fill
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </header>
  );
}
