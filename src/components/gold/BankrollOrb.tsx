import { useEffect, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { appliedGoldIntensity } from "@/lib/goldTheme";
import { palette } from "@/lib/palette";
import { cn, formatNokPlain, formatPct, plColor } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export type BankrollOrbProps = {
  /** Snapshot equity NOK (`bankroll.equity_nok ?? risk.equity_nok`). */
  equity: number;
  todayPl?: number | null;
  /** `portfolio_ev_on_stake` fraction (0.056 → +5.6%). Omit if not usable. */
  simEv?: number | null;
  size?: number;
  /** Applied 0–100 from `appliedGoldIntensity`. Settings preview passes local. */
  intensity?: number;
  className?: string;
};

export function BankrollOrb({
  equity,
  todayPl,
  simEv,
  size,
  intensity,
  className,
}: BankrollOrbProps) {
  const storedTheme = useAppStore((s) => s.settings.goldTheme);
  const storedIntensity = useAppStore((s) => s.settings.goldIntensity);
  const applied =
    intensity != null && Number.isFinite(intensity)
      ? intensity
      : appliedGoldIntensity(storedIntensity, storedTheme);

  const [spin, setSpin] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setSpin(!mq.matches && applied >= 40);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [applied]);

  const box =
    size != null
      ? { width: size, height: size }
      : { width: "min(220px, 28vh)", height: "min(220px, 28vh)" };

  const showSim = simEv != null && Number.isFinite(simEv);

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={box}
      aria-label={`Equity ${formatNokPlain(equity)} NOK`}
    >
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <g className={spin ? "gold-orb-spin" : undefined}>
          <circle
            cx="100"
            cy="100"
            r="92"
            fill="none"
            stroke={palette.goldHot}
            strokeOpacity={0.4}
            strokeWidth="1.25"
            strokeDasharray="5 9"
          />
          <circle
            cx="100"
            cy="100"
            r="76"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.3}
            strokeWidth="1"
            strokeDasharray="4 8"
          />
          <circle
            cx="100"
            cy="100"
            r="60"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.2}
            strokeWidth="1"
            strokeDasharray="3 7"
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold/80">
          EQUITY
        </div>
        <div className="gold-display mt-1">{formatNokPlain(equity)}</div>
        <div className="mt-1 text-[12px] text-muted-foreground">NOK</div>
        {todayPl != null && (
          <div className={cn("mt-1.5 text-[12px] tabular-nums", plColor(todayPl))}>
            {todayPl > 0 ? "+" : ""}
            {formatNokPlain(todayPl)}{" "}
            <span className="text-muted-foreground">today (Oslo)</span>
          </div>
        )}
        {showSim && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="mt-1 cursor-help text-[11px] tabular-nums text-violet">
                Sim EV {formatPct(simEv)}
              </div>
            </TooltipTrigger>
            <TooltipContent>advisory · simulator_last.json</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
