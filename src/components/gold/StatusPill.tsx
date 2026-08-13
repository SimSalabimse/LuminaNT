import { cn, resultBadgeClass, resultDisplayLabel } from "@/lib/utils";

export function StatusPill({
  result,
  className,
}: {
  result: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        resultBadgeClass(result),
        className
      )}
    >
      {resultDisplayLabel(result)}
    </span>
  );
}
