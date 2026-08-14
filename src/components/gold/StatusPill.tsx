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

function chromePillClass(result: string, caption?: string): string {
  const r = normalizeResultKey(result);
  const cap = normalizeResultKey(caption ?? "");
  if (r === "clear" || cap === "betyes") {
    return "bg-gold/20 text-gold-hot border-gold";
  }
  if (r === "reduced") {
    return resultBadgeClass("pending");
  }
  return resultBadgeClass("loss");
}

export function StatusPill({
  result,
  className,
  tone = "result",
  caption,
}: {
  result: string;
  className?: string;
  tone?: "result" | "chrome";
  caption?: string;
}) {
  const chrome = tone === "chrome";
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        chrome && "whitespace-nowrap leading-none",
        chrome ? chromePillClass(result, caption) : resultBadgeClass(result),
        className
      )}
    >
      {caption ?? statusPillLabel(result)}
    </span>
  );
}
