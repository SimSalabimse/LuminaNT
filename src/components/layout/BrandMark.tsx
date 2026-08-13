import { cn } from "@/lib/utils";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5 min-w-0", compact && "gap-2")}>
      <div
        className={cn(
          "relative shrink-0 brand-orb ring-1 ring-white/20",
          compact ? "h-8 w-8 rounded-xl" : "h-9 w-9 rounded-[0.7rem]"
        )}
      >
        <span className="absolute inset-[3px] rounded-[inherit] border border-black/25" />
        <span className="absolute inset-0 flex items-center justify-center font-display text-[1.15rem] leading-none text-slate-950 pt-0.5">
          L
        </span>
      </div>
      <div className="hidden sm:flex flex-col leading-none min-w-0">
        <span className="font-display text-[1.45rem] tracking-tight text-foreground">
          Lumina
          <span className="text-gradient-brand italic ml-1">NT</span>
        </span>
        {!compact && (
          <span className="mt-1 text-[10px] uppercase tracking-[0.22em] text-muted-foreground/80">
            private desk
          </span>
        )}
      </div>
    </div>
  );
}
