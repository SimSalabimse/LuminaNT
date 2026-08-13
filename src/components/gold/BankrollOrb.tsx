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

  const box =
    size != null
      ? { width: size, height: size }
      : { width: "min(320px, 38vh)", height: "min(320px, 38vh)" };

  const showSim = simEv != null && Number.isFinite(simEv);

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={box}
      aria-label={`Equity ${formatNokPlain(equity)} NOK`}
    >
      <div className="gold-orb-halo" />
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 h-full w-full drop-shadow-[0_0_28px_rgba(201,162,39,0.55)]"
        aria-hidden
      >
        <defs>
          <radialGradient id="orbFill" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#F5D76A" stopOpacity="0.55" />
            <stop offset="38%" stopColor="#C9A227" stopOpacity="0.22" />
            <stop offset="78%" stopColor="#3A2A0A" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0A0804" stopOpacity="0.95" />
          </radialGradient>
          <radialGradient id="orbSheen" cx="32%" cy="28%" r="45%">
            <stop offset="0%" stopColor="#FFF4C2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F5D76A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="86" fill="url(#orbFill)" />
        <circle cx="100" cy="100" r="86" fill="url(#orbSheen)" />
        {[
          [18, 42],
          [156, 58],
          [48, 148],
          [132, 162],
          [72, 28],
          [168, 118],
          [28, 98],
        ].map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i % 2 ? 1.1 : 0.7}
            fill={palette.goldHot}
            opacity={0.35 + (i % 3) * 0.12}
          />
        ))}
        <g className={spin ? "gold-orb-spin" : undefined}>
          <circle
            cx="100"
            cy="100"
            r="94"
            fill="none"
            stroke={palette.goldHot}
            strokeOpacity={0.85}
            strokeWidth="1.6"
            strokeDasharray="3 7"
          />
          <circle
            cx="100"
            cy="100"
            r="88"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.55}
            strokeWidth="1.1"
          />
          <circle
            cx="100"
            cy="100"
            r="72"
            fill="none"
            stroke={palette.goldBright}
            strokeOpacity={0.35}
            strokeWidth="0.9"
            strokeDasharray="2 6"
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F5D76A]">
          Bankroll
        </div>
        <div className="gold-display-lg mt-1.5">{formatNokPlain(equity)}</div>
        <div className="mt-1 text-[11px] uppercase tracking-[0.18em] text-gold/70">
          NOK
        </div>
        {todayPl != null && (
          <div className={cn("mt-2 text-[13px] tabular-nums", plColor(todayPl))}>
            {todayPl > 0 ? "+" : ""}
            {formatNokPlain(todayPl)}{" "}
            <span className="text-muted-foreground">today</span>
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
