import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

export type EmptyStateKind =
  | "honest_empty"
  | "process_miss"
  | "coverage_unavailable"
  | "no_host"
  | "stale"
  | "cli_failed"
  | "neutral";

export type EmptyStateTone = "ok" | "warn" | "neutral" | "loss";

interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
  tone?: EmptyStateTone;
  kind?: EmptyStateKind;
}

const kindTone: Record<EmptyStateKind, EmptyStateTone> = {
  honest_empty: "neutral",
  process_miss: "loss",
  coverage_unavailable: "loss",
  no_host: "neutral",
  stale: "warn",
  cli_failed: "loss",
  neutral: "neutral",
};

const toneShell: Record<EmptyStateTone, string> = {
  neutral: "border-white/[0.1]",
  ok: "border-profit/25 bg-profit/[0.04]",
  warn: "border-pending/30 bg-pending/[0.05]",
  loss: "border-loss/30 bg-loss/[0.05]",
};

const toneIcon: Record<EmptyStateTone, string> = {
  neutral: "bg-primary/10 border-primary/20 text-primary/80",
  ok: "bg-profit/10 border-profit/25 text-profit",
  warn: "bg-pending/10 border-pending/30 text-pending",
  loss: "bg-loss/10 border-loss/30 text-loss",
};

const kindRail: Record<EmptyStateKind, string> = {
  honest_empty: "",
  process_miss: "border-l-[3px] border-l-loss",
  coverage_unavailable: "border-l-[3px] border-l-loss",
  no_host: "",
  stale: "border-l-[3px] border-l-pending",
  cli_failed: "border-l-[3px] border-l-loss",
  neutral: "",
};

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className,
  compact,
  tone,
  kind = "neutral",
}: EmptyStateProps) {
  const resolved = tone ?? kindTone[kind];
  return (
    <div
      className={cn(
        "empty-state relative overflow-hidden rounded-[10px]",
        toneShell[resolved],
        kindRail[kind],
        compact ? "py-8 px-4" : "py-14 px-6",
        className
      )}
    >
      <div
        className={cn(
          "h-12 w-12 rounded-[10px] border flex items-center justify-center relative",
          toneIcon[resolved]
        )}
      >
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </div>
      <div className="space-y-1 max-w-sm relative">
        <h3 className="text-sm font-semibold text-foreground tracking-tight">
          {title}
        </h3>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="mt-1 relative">{action}</div>}
    </div>
  );
}
