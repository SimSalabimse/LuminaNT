import type { ReactNode } from "react";
import { GoldCard } from "@/components/gold/GoldCard";
import { cn } from "@/lib/utils";

export type KpiTileTone = "profit" | "loss" | "gold" | "neutral";

export type KpiTileDelta = {
  text: string;
  tone: "profit" | "loss" | "neutral";
};

type KpiTileProps = {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: KpiTileTone;
  /** Mini spark from real series points (P/L days). Gold stroke is chrome, not profit. */
  spark?: number[];
  delta?: KpiTileDelta | null;
  className?: string;
};

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 96;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 1.5 - ((v - min) / span) * (h - 3);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 opacity-80"
      aria-hidden
    >
      <polyline
        fill="none"
        stroke="#C9A227"
        strokeWidth="1.8"
        style={{ filter: "drop-shadow(0 0 4px rgba(201,162,39,0.7))" }}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
      />
    </svg>
  );
}

export function KpiTile({
  label,
  value,
  hint,
  tone = "neutral",
  spark,
  delta,
  className,
}: KpiTileProps) {
  return (
    <GoldCard hero className={cn("relative overflow-hidden px-3.5 py-3.5", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">{label}</div>
        {delta ? (
          <span
            className={cn(
              "shrink-0 text-[10px] font-semibold tabular-nums",
              delta.tone === "profit" && "text-profit",
              delta.tone === "loss" && "text-loss",
              delta.tone === "neutral" && "text-muted-foreground"
            )}
          >
            {delta.text}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div
          className={cn(
            "font-[Outfit] text-[26px] font-semibold tabular-nums tracking-tight leading-none",
            tone === "profit" && "text-profit",
            tone === "loss" && "text-loss",
            tone === "gold" && "text-primary",
            tone === "neutral" && "text-foreground"
          )}
        >
          {value}
        </div>
        {spark && spark.length >= 2 ? <Spark values={spark} /> : null}
      </div>
      {hint != null && hint !== false && hint !== "" ? (
        <div className="mt-1.5 text-[10px] text-muted-foreground leading-snug">
          {hint}
        </div>
      ) : null}
    </GoldCard>
  );
}
