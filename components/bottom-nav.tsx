"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, CreditCard, Plus, BarChart3, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  onOpenQuickAdd: () => void;
}

export function BottomNav({ onOpenQuickAdd }: BottomNavProps) {
  const pathname = usePathname();

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/transactions", label: "Txns", icon: CreditCard },
    { href: "#add", label: "Add", icon: Plus, isAction: true },
    { href: "/reports", label: "Reports", icon: BarChart3 },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pb-safe">
      <div className="mx-auto max-w-md px-4 pb-3">
        <div className="glass-card flex items-center justify-around rounded-2xl py-2 shadow-2xl border border-white/10 backdrop-blur-xl">
          {items.map((item) => {
            const Icon = item.icon;
            if (item.isAction) {
              return (
                <button
                  key={item.label}
                  onClick={onOpenQuickAdd}
                  className="flex h-12 w-12 -translate-y-3 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white shadow-lg shadow-blue-500/40 transition-transform active:scale-95 hover:scale-105"
                  aria-label="Add Transaction"
                >
                  <Plus className="h-6 w-6 stroke-[2.5]" />
                </button>
              );
            }

            const isActive = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-1 py-1 px-3 text-[11px] font-medium transition-colors",
                  isActive
                    ? "text-blue-400 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Icon className={cn("h-5 w-5", isActive ? "text-blue-400" : "text-slate-400")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
