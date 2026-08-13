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
  const pct = share != null ? Math.round(share * 100) : null;
  const gateKey = gate ? (String(gate) as BettingGate) : null;
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = pct != null ? (pct / 100) * circ : 0;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E0B83A]">
        Risk exposure
      </div>
      <div className="mt-2 flex min-h-0 flex-1 items-center gap-3">
        <div className="relative h-[76px] w-[76px] shrink-0">
          <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
            <circle
              cx="36"
              cy="36"
              r={r}
              fill="none"
              stroke="rgba(201,162,39,0.16)"
              strokeWidth="5"
            />
            <circle
              cx="36"
              cy="36"
              r={r}
              fill="none"
              stroke="#C9A227"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circ}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-[15px] font-semibold tabular-nums text-[#E0B83A]">
              {pct == null ? "—" : `${pct}%`}
            </span>
          </div>
        </div>
        <dl className="min-w-0 flex-1 space-y-1 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Open risk</dt>
            <dd className="font-mono tabular-nums text-[#E0B83A]">
              {formatNokPlain(openRisk)}
            </dd>
          </div>
          {remaining != null && Number.isFinite(remaining) && (
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Remaining</dt>
              <dd className="font-mono tabular-nums">
                {formatNokPlain(remaining)}
              </dd>
            </div>
          )}
          {simVar5 != null && Number.isFinite(simVar5) && (
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">VaR 5%</dt>
              <dd className="font-mono tabular-nums text-violet">
                {formatNokPlain(simVar5)}
              </dd>
            </div>
          )}
          {gateKey && (
            <div className="pt-0.5">
              <Badge variant={gateBadgeVariant(gateKey)} className="rounded-full">
                {gateKey}
              </Badge>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
