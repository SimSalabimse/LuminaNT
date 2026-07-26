import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

export type EmptyStateTone = "ok" | "warn" | "neutral";

interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
  /** Border/icon tint only. Default neutral. */
  tone?: EmptyStateTone;
}

const toneShell: Record<EmptyStateTone, string> = {
  neutral: "border-white/[0.1]",
  ok: "border-profit/25 bg-profit/[0.04]",
  warn: "border-pending/30 bg-pending/[0.05]",
};

const toneIcon: Record<EmptyStateTone, string> = {
  neutral: "bg-primary/10 border-primary/20 text-primary/80 shadow-[0_0_24px_-8px_hsl(var(--primary)/0.4)]",
  ok: "bg-profit/10 border-profit/25 text-profit shadow-[0_0_24px_-8px_hsl(var(--profit)/0.35)]",
  warn: "bg-pending/10 border-pending/30 text-pending shadow-[0_0_24px_-8px_hsl(var(--pending)/0.35)]",
};

const toneWash: Record<EmptyStateTone, string> = {
  neutral: "from-primary/[0.04]",
  ok: "from-profit/[0.06]",
  warn: "from-pending/[0.07]",
};

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className,
  compact,
  tone = "neutral",
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "empty-state relative overflow-hidden",
        toneShell[tone],
        compact ? "py-8 px-4" : "py-14 px-6",
        className
      )}
    >
      <div
        className={cn(
          "absolute inset-0 bg-gradient-to-b to-transparent pointer-events-none",
          toneWash[tone]
        )}
      />
      <div
        className={cn(
          "h-12 w-12 rounded-2xl border flex items-center justify-center relative",
          toneIcon[tone]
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
