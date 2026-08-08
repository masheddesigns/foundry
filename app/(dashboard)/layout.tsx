"use client";

import { useState } from "react";
import { Navbar } from "@/components/navbar";
import { BottomNav } from "@/components/bottom-nav";
import { CommandMenu } from "@/components/command-menu";
import { QuickAddSheet } from "@/components/quick-add-sheet";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  return (
    <div className="relative min-h-screen bg-background pb-28">
      <Navbar onOpenCommand={() => setIsCommandOpen(true)} />
      <main className="mx-auto max-w-5xl px-4 pt-6">{children}</main>
      <BottomNav onOpenQuickAdd={() => setIsQuickAddOpen(true)} />

      <CommandMenu
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
      />

      <QuickAddSheet
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
      />
    </div>
  );
}
