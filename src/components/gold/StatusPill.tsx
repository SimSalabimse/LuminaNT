import {
  cn,
  normalizeResultKey,
  resultBadgeClass,
  resultDisplayLabel,
} from "@/lib/utils";

function statusPillLabel(result: string): string {
  const r = normalizeResultKey(result);
  if (r === "win") return "Won";
  if (r === "loss") return "Lost";
  return resultDisplayLabel(result);
}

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
      {statusPillLabel(result)}
    </span>
  );
}
