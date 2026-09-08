"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Layers, CalendarDays, Plus, BarChart3, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  onOpenQuickAdd: () => void;
}

export function BottomNav({ onOpenQuickAdd }: BottomNavProps) {
  const pathname = usePathname();

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/transactions", label: "Ledger", icon: Receipt },
    { href: "#add", label: "Add", icon: Plus, isAction: true },
    { href: "/projects", label: "Projects", icon: Layers },
    { href: "/reports", label: "Reports", icon: BarChart3 },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pb-safe" suppressHydrationWarning>
      <div className="mx-auto max-w-md px-3 pb-3" suppressHydrationWarning>
        <div className="glass-dock flex items-center justify-around rounded-2xl py-1.5 shadow-2xl border" suppressHydrationWarning>
          {items.map((item) => {
            const Icon = item.icon;
            if (item.isAction) {
              return (
                <button
                  key={item.label}
                  onClick={onOpenQuickAdd}
                  className="flex h-11 w-11 -translate-y-3 items-center justify-center rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 text-white shadow-lg shadow-rose-500/40 transition-transform active:scale-95 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Add Expense"
                >
                  <Plus className="h-6 w-6 stroke-[2.5]" />
                </button>
              );
            }

            const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-1 px-3 text-[10px] font-medium transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isActive
                    ? "text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("h-4.5 w-4.5", isActive ? "text-primary" : "text-muted-foreground")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
