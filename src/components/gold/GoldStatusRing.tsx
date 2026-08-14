import { cn } from "@/lib/utils";

const SIZE = 88;
const CX = SIZE / 2;

export function GoldStatusRing({
  canBet,
  gate,
  className,
}: {
  canBet: boolean;
  gate: string;
  className?: string;
}) {
  const mid = canBet ? "#C9A227" : "#FF6B7A";
  const ink = canBet ? "#E0B83A" : "#FF6B7A";

  return (
    <div
      className={cn(
        "relative h-[88px] w-[88px] shrink-0",
        className
      )}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full">
        <circle
          cx={CX}
          cy={CX}
          r={42}
          fill="none"
          stroke="rgba(201,162,39,0.28)"
          strokeWidth={1}
          strokeDasharray="2 5"
        />
        <circle
          cx={CX}
          cy={CX}
          r={37}
          fill="none"
          stroke={mid}
          strokeWidth={3}
        />
        <circle
          cx={CX}
          cy={CX}
          r={33}
          fill="none"
          stroke="rgba(245,215,106,0.25)"
          strokeWidth={1}
        />
        <circle cx={CX} cy={CX} r={30} fill="#0B0E14" />
      </svg>
      <div
        className="absolute inset-0 flex flex-col items-center justify-center"
        style={{ color: ink }}
      >
        <span className="text-[11px] uppercase tracking-[0.16em]">
          {canBet ? "YES" : "NO"}
        </span>
        <span className="max-w-[4.5rem] truncate text-[14px] font-semibold leading-none">
          {gate}
        </span>
      </div>
    </div>
  );
}
