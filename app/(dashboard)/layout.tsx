"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { BottomNav } from "@/components/bottom-nav";
import { QuickAddSheet } from "@/components/quick-add-sheet";
import { CommandMenu } from "@/components/command-menu";
import { AuthGuard } from "@/components/auth-guard";
import { RealtimeSyncProvider } from "@/lib/realtime";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <AuthGuard>
      <RealtimeSyncProvider>
        <div className="relative min-h-screen bg-background pb-28 overflow-x-hidden" suppressHydrationWarning>
          <Navbar onOpenCommand={() => setIsCommandOpen(true)} />
          <main className="mx-auto max-w-5xl px-4 pt-4 min-w-0 overflow-x-hidden">{children}</main>
          <BottomNav onOpenQuickAdd={() => setIsQuickAddOpen(true)} />

          <QuickAddSheet
            isOpen={isQuickAddOpen}
            onClose={() => setIsQuickAddOpen(false)}
          />

          <CommandMenu
            isOpen={isCommandOpen}
            onClose={() => setIsCommandOpen(false)}
            onOpenQuickAdd={() => {
              setIsCommandOpen(false);
              setIsQuickAddOpen(true);
            }}
          />
        </div>
      </RealtimeSyncProvider>
    </AuthGuard>
  );
}
