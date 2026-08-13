import { Badge } from "@/components/ui/badge";
import { gateBadgeVariant, type BettingGate } from "@/lib/riskStatus";
import { cn, formatNokPlain } from "@/lib/utils";

export type GoldRiskGaugeProps = {
  openRisk: number;
  /** Engine `regimeOpenCap` only. Ignored unless finite and > 0. */
  regimeOpenCap?: number | null;
  remaining?: number | null;
  gate?: BettingGate | string;
  /** Advisory VaR from `normalizePortfolioSim(...).sim?.var_5pct`. */
  simVar5?: number | null;
  className?: string;
};

function usableCap(cap: number | null | undefined): number | null {
  return cap != null && Number.isFinite(cap) && cap > 0 ? cap : null;
}

export function GoldRiskGauge({
  openRisk,
  regimeOpenCap,
  remaining,
  gate,
  simVar5,
  className,
}: GoldRiskGaugeProps) {
  const cap = usableCap(regimeOpenCap);
  const share = cap != null ? Math.min(1, Math.max(0, openRisk / cap)) : null;
  const gateKey = gate ? (String(gate) as BettingGate) : null;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold/80">
        Open risk
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="font-sans text-[22px] font-semibold tabular-nums tracking-tight text-gold">
          {formatNokPlain(openRisk)}
        </span>
        <span className="text-[12px] text-muted-foreground">NOK</span>
        {share != null && cap != null && (
          <span className="ml-auto font-mono text-[12px] tabular-nums text-muted-foreground">
            {Math.round(share * 100)}%
          </span>
        )}
      </div>
      {share != null && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          aria-label="Open risk versus regime cap"
        >
          <div
            className="h-full rounded-full bg-gold"
            style={{ width: `${share * 100}%` }}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        {remaining != null && Number.isFinite(remaining) && (
          <span>
            Remaining {formatNokPlain(remaining)} NOK
          </span>
        )}
        {gateKey && (
          <Badge variant={gateBadgeVariant(gateKey)} className="rounded-full">
            {gateKey}
          </Badge>
        )}
      </div>
      {simVar5 != null && Number.isFinite(simVar5) && (
        <div className="text-[11px] tabular-nums text-violet">
          Sim VaR5 {formatNokPlain(simVar5)} · advisory
        </div>
      )}
    </div>
  );
}
