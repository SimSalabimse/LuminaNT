import type { ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface MetricLabelProps {
  label: ReactNode;
  /** Tooltip body; when omitted, renders a plain label (no tooltip chrome). */
  tooltip?: ReactNode;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * Section/metric label with optional tooltip.
 * Uses the app-global TooltipProvider in main.tsx — do not nest another provider.
 */
export function MetricLabel({
  label,
  tooltip,
  className,
  side = "top",
}: MetricLabelProps) {
  const base = cn("section-label inline-flex items-center gap-1", className);

  if (tooltip == null || tooltip === false || tooltip === "") {
    return <span className={base}>{label}</span>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            base,
            "cursor-help border-b border-dotted border-muted-foreground/40"
          )}
        >
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}
