"use client";

import { ActivityItem } from "@/types";
import { formatTimeAgo } from "@/lib/utils";
import { Activity, DollarSign, CheckSquare, FileText, UserPlus } from "lucide-react";

interface ActivityFeedProps {
  items: ActivityItem[];
}

export function ActivityFeed({ items }: ActivityFeedProps) {
  if (items.length === 0) {
    return <div className="py-6 text-center text-xs text-slate-400">No activity logged yet.</div>;
  }

  const renderIcon = (type: string) => {
    switch (type) {
      case "transaction_created":
        return <DollarSign className="h-3.5 w-3.5 text-rose-400" />;
      case "task_completed":
      case "task_created":
        return <CheckSquare className="h-3.5 w-3.5 text-blue-400" />;
      case "note_added":
        return <FileText className="h-3.5 w-3.5 text-purple-400" />;
      default:
        return <Activity className="h-3.5 w-3.5 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-3 rounded-xl bg-slate-900/60 p-3 text-xs border border-white/5">
          <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950 border border-white/10 shrink-0">
            {renderIcon(item.type)}
          </div>
          <div className="flex-1">
            <div className="text-slate-200">
              <span className="font-bold text-white">{item.actor_name || "Team member"}</span>{" "}
              {item.description}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {formatTimeAgo(item.created_at)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
