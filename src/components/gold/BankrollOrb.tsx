import { useEffect, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { appliedGoldIntensity } from "@/lib/goldTheme";
import { orbEquityPx } from "@/lib/homeLayout";
import { cn, formatNokPlain, formatPct, plColor } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export type BankrollOrbProps = {
  equity: number;
  todayPl?: number | null;
  simEv?: number | null;
  size?: number;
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

  const boxPx = size != null && Number.isFinite(size) ? size : 160;
  const box = { width: boxPx, height: boxPx };
  const equityPx = orbEquityPx(boxPx);

  const showSim = simEv != null && Number.isFinite(simEv);
  const plPct =
    todayPl != null && Number.isFinite(todayPl) && equity
      ? todayPl / Math.max(Math.abs(equity - todayPl), 1)
      : null;

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={box}
      aria-label={`Equity ${formatNokPlain(equity)} NOK`}
    >
      <img
        src="/desk/bankroll-globe.jpg"
        alt=""
        className="absolute inset-0 h-full w-full rounded-full object-cover"
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-[6%] rounded-full border border-[#C9A227]/35",
          spin && "gold-orb-spin"
        )}
        aria-hidden
      />
      <div
        className="absolute inset-[18%] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(5,7,11,0.78) 0%, rgba(5,7,11,0.42) 62%, transparent 100%)",
        }}
      />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
        <div className="text-[13px] font-semibold uppercase tracking-[0.24em] text-[#F5D76A]">
          Bankroll
        </div>
        <div
          className="gold-display-lg mt-1.5"
          style={{ fontSize: equityPx }}
        >
          {formatNokPlain(equity)}
        </div>
        <div className="mt-1 text-[12px] uppercase tracking-[0.22em] text-gold/70">
          NOK
        </div>
        {todayPl != null && (
          <div className="mt-3 min-w-[58%] rounded-md border border-[rgba(201,162,39,0.28)] bg-[#05070b]/70 px-3 py-1.5">
            <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Today P/L
            </div>
            <div
              className={cn(
                "mt-0.5 font-mono text-[17px] font-semibold tabular-nums",
                plColor(todayPl)
              )}
            >
              {todayPl > 0 ? "+" : ""}
              {formatNokPlain(todayPl)}
              {plPct != null && (
                <span className="ml-1.5 text-[11px] font-medium">
                  {formatPct(plPct)}
                </span>
              )}
            </div>
          </div>
        )}
        {showSim && (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="mt-1.5 cursor-help text-[11px] tabular-nums text-violet">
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
