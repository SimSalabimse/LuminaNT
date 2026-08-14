import { parseKickoffIsoMs } from "@/components/gold/FeaturedEventCard";
import { cn } from "@/lib/utils";

export function formatKoShort(iso: string, now = new Date()): string {
  const ms = parseKickoffIsoMs(iso);
  if (ms == null) return "—";
  const d = new Date(ms);
  const tm = new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Oslo",
  }).format(d);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Oslo",
  }).format(now);
  if (day === today) return `TODAY ${tm}`;
  const wd = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    weekday: "short",
  })
    .format(d)
    .toUpperCase();
  return `${wd} ${tm}`;
}

export function OsloKoChip({
  kickoffIso,
  now,
  className,
}: {
  kickoffIso: string;
  now?: Date;
  className?: string;
}) {
  const label = formatKoShort(kickoffIso, now);
  const space = label.indexOf(" ");
  const kicker = space >= 0 ? label.slice(0, space) : label;
  const time = space >= 0 ? label.slice(space + 1) : "";

  return (
    <div
      className={cn(
        "min-w-[96px] shrink-0 rounded-lg border border-[rgba(201,162,39,0.32)] px-2 py-1 text-center",
        className
      )}
    >
      {label === "—" || !time ? (
        <span className="font-mono text-[11px] tabular-nums text-match-ink">
          {label}
        </span>
      ) : (
        <>
          <div className="text-[9px] font-semibold uppercase text-gold/70">
            {kicker}
          </div>
          <div className="font-mono text-[12px] tabular-nums text-match-ink">
            {time}
          </div>
        </>
      )}
    </div>
  );
}
