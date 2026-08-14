import { Badge } from "@/components/ui/badge";
import { gateBadgeVariant, type BettingGate } from "@/lib/riskStatus";
import {
  GAUGE_R,
  GAUGE_SIZE,
  GAUGE_STROKE,
  goldRiskGaugeArc,
  riskShare,
} from "@/lib/goldRiskGauge";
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

export function GoldRiskGauge({
  openRisk,
  regimeOpenCap,
  remaining,
  gate,
  simVar5,
  className,
}: GoldRiskGaugeProps) {
  const share = riskShare(openRisk, regimeOpenCap);
  const pct = share != null ? Math.round(share * 100) : null;
  const gateKey = gate ? (String(gate) as BettingGate) : null;
  const arc = share != null && share > 0 ? goldRiskGaugeArc(share) : null;
  const cx = GAUGE_SIZE / 2;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E0B83A]">
        Risk exposure
      </div>
      <div className="mt-2 flex min-h-0 flex-1 items-center gap-3">
        <div className="relative h-[88px] w-[88px] shrink-0">
          <svg
            viewBox={`0 0 ${GAUGE_SIZE} ${GAUGE_SIZE}`}
            className="h-full w-full"
          >
            <circle
              cx={cx}
              cy={cx}
              r={GAUGE_R}
              fill="none"
              stroke="rgba(201,162,39,0.22)"
              strokeWidth={1.5}
            />
            {arc ? (
              <path
                d={arc.d}
                fill="none"
                stroke="#F5D76A"
                strokeWidth={GAUGE_STROKE}
                strokeLinecap="round"
              />
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-[18px] font-semibold tabular-nums text-[#E0B83A]">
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
