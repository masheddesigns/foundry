"use client";

import { ActivityItem } from "@/types";
import { formatTimeAgo } from "@/lib/utils";
import { Activity, DollarSign, CheckSquare, FileText, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActivityFeedProps {
  items: ActivityItem[];
}

export function ActivityFeed({ items }: ActivityFeedProps) {
  if (items.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-muted-foreground">
        No activity recorded yet in this project.
      </div>
    );
  }

  const renderIcon = (type: string) => {
    switch (type) {
      case "transaction_created":
        return <DollarSign className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />;
      case "task_completed":
      case "task_created":
        return <CheckSquare className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />;
      case "note_added":
        return <FileText className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />;
      default:
        return <Activity className="h-3.5 w-3.5 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-3 rounded-xl bg-surface-muted p-3 text-xs border border-border"
        >
          <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-border shrink-0">
            {renderIcon(item.type)}
          </div>
          <div className="min-w-0">
            <div className="text-foreground">
              <span className="font-bold text-foreground">
                {item.actor_name || "Team member"}
              </span>{" "}
              <span className="text-muted-foreground">{item.description}</span>
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              {formatTimeAgo(item.created_at)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
