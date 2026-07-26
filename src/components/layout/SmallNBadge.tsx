import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface SmallNBadgeProps {
  n: number;
  /** Show badge when n < threshold. Default 10. */
  threshold?: number;
  className?: string;
  /** Override chip text; default `n={n} · low sample`. */
  label?: string;
}

/**
 * Flags small samples so extreme % are not read as decision-grade.
 * Renders nothing when n ≥ threshold.
 */
export function SmallNBadge({
  n,
  threshold = 10,
  className,
  label,
}: SmallNBadgeProps) {
  if (n == null || Number.isNaN(n) || n >= threshold) return null;
  return (
    <Badge
      variant="warning"
      className={cn(
        "font-mono text-[10px] font-semibold tracking-normal",
        className
      )}
      title={`Sample size n=${n} is below ${threshold} — treat with caution`}
    >
      {label ?? `n=${n} · low sample`}
    </Badge>
  );
}
