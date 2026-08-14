import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { GoldCard } from "@/components/gold/GoldCard";
import { TeamMark } from "@/components/gold/TeamMark";
import type { FeaturedEvent } from "@/lib/featuredEvent";
import type { ShortlistCard } from "@/lib/capital";
import type { OneXTwoLines } from "@/lib/odds";
import { entityKindForSport } from "@/lib/sportPlates";
import { cn, formatPct } from "@/lib/utils";
import type { OddsLine } from "@/types";

export function featuredToCard(ev: FeaturedEvent): ShortlistCard {
  return {
    id: ev.betId || ev.eventId || ev.match,
    match: ev.match,
    selection: ev.selection || "",
    odds: ev.odds ?? 0,
    stake: ev.stake ?? 0,
    ev: ev.ev ?? null,
    grade: "",
    band: "",
    pModel: ev.pModel ?? null,
    sizeMode: null,
    unit: null,
    rules: null,
    betId: ev.betId ?? null,
    result: ev.result ?? null,
    status: "open",
    statusReason: "",
    notes: "",
    sport: ev.sport,
  };
}

/** Parse kickoff ISO; naive strings get Europe/Oslo (+02:00) fallback — not local. */
export function parseKickoffIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
  const withTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(normalized)
    ? normalized
    : `${normalized}+02:00`;
  const t = Date.parse(withTz);
  return Number.isFinite(t) ? t : null;
}

export function formatOsloDateTime(ms: number): string {
  return new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatCountdown(ms: number, nowMs: number): string {
  const rem = Math.max(0, Math.floor((ms - nowMs) / 1000));
  const h = Math.floor(rem / 3600);
  const m = Math.floor((rem % 3600) / 60);
  const s = rem % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

export type OneXTwoFallback = Pick<OddsLine, "decimal_odds"> &
  Partial<Pick<OddsLine, "selection" | "market">>;

function collectLegs(oneXTwo: OneXTwoLines): { key: string; line: OddsLine }[] {
  const legs: { key: string; line: OddsLine }[] = [];
  if (oneXTwo.one) legs.push({ key: "1", line: oneXTwo.one });
  if (oneXTwo.draw) legs.push({ key: "X", line: oneXTwo.draw });
  if (oneXTwo.two) legs.push({ key: "2", line: oneXTwo.two });
  return legs;
}

export function InertOneXTwo({
  oneXTwo,
  fallback,
  compact,
}: {
  oneXTwo: OneXTwoLines;
  fallback?: OneXTwoFallback | null;
  compact?: boolean;
}) {
  const legs = collectLegs(oneXTwo);
  if (legs.length) {
    return (
      <div
        className={cn("shrink-0", compact ? "flex gap-1" : "flex gap-1.5")}
        aria-hidden
      >
        {legs.map((leg) => (
          <div
            key={leg.key}
            className={
              compact
                ? "min-w-[36px] rounded-md border border-[rgba(201,162,39,0.32)] bg-[#12100a] px-1.5 py-0.5 text-center"
                : "min-h-[40px] min-w-[44px] flex-1 rounded-lg border border-[rgba(201,162,39,0.38)] bg-[#12100a] px-2 py-2 text-center"
            }
          >
            <div className="text-[10px] font-semibold uppercase text-gold/80">
              {leg.key}
            </div>
            <div className="font-mono text-[14px] font-semibold tabular-nums text-[#F5D76A]">
              {leg.line.decimal_odds.toFixed(2)}
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (fallback && Number.isFinite(fallback.decimal_odds)) {
    return (
      <div
        aria-hidden
        className="min-w-[64px] shrink-0 rounded-lg border border-[rgba(201,162,39,0.38)] bg-[#12100a] px-2 py-1.5 text-center"
      >
        <div className="truncate text-[9px] uppercase text-gold/80">
          {fallback.selection || fallback.market}
        </div>
        <div className="font-mono text-[14px] font-semibold tabular-nums text-[#F5D76A]">
          {fallback.decimal_odds.toFixed(2)}
        </div>
      </div>
    );
  }
  return null;
}

function CrownOrnament() {
  return (
    <svg
      viewBox="0 0 28 28"
      className="pointer-events-none absolute -right-1 top-0 h-16 w-16 opacity-20"
      aria-hidden
    >
      <path
        d="M5.2 18.4 8.4 8.2l5.6 7.1 5.6-7.1 3.2 10.2"
        fill="none"
        stroke="#F5D76A"
        strokeWidth="1.35"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M5 18.6h18v2.1c0 .7-.5 1.2-1.2 1.2H6.2C5.5 21.9 5 21.4 5 20.7v-2.1z"
        fill="#C9A227"
        fillOpacity="0.25"
        stroke="#C9A227"
        strokeWidth="0.85"
      />
      <circle cx="8.4" cy="7.3" r="1.3" fill="#F5D76A" />
      <circle cx="14" cy="5.4" r="1.5" fill="#F5D76A" />
      <circle cx="19.6" cy="7.3" r="1.3" fill="#F5D76A" />
    </svg>
  );
}

export type FeaturedEventCardProps = {
  event: FeaturedEvent;
  canAck: boolean;
  canAbandon: boolean;
  busy?: boolean;
  refreshing?: boolean;
  mutatorsOff?: boolean;
  onPlaceAck: (card: ShortlistCard) => void;
  onAbandon: (card: ShortlistCard) => void;
};

function useWideFeatured() {
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1440 : true
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1440px)");
    const apply = () => setWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return wide;
}

export function FeaturedEventCard({
  event,
  canAck,
  canAbandon,
  busy,
  refreshing,
  mutatorsOff,
  onPlaceAck,
  onAbandon,
}: FeaturedEventCardProps) {
  const kickMs = parseKickoffIsoMs(event.kickoffIso || event.kickoff);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const wide = useWideFeatured();
  const remSec =
    kickMs == null ? null : Math.max(0, Math.floor((kickMs - nowMs) / 1000));
  const showCountdown = remSec != null && remSec > 0;
  const showButtons = canAck || canAbandon;

  useEffect(() => {
    if (kickMs == null) return;
    if (typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      if (mq.matches) return;
    }
    const tick = () => {
      const n = Date.now();
      setNowMs(n);
      if (kickMs <= n) window.clearInterval(id);
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [kickMs]);

  const card = featuredToCard(event);
  const showP = event.pModel != null && Number.isFinite(event.pModel);
  const kind = entityKindForSport(event.sport);
  const markSize = wide ? 40 : 32;
  const nameCls = wide ? "text-[20px]" : "text-[16px]";

  return (
    <GoldCard
      hero
      className="relative overflow-hidden p-3 min-[1440px]:p-3.5"
      data-testid="featured-event"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F5D76A]">
          Featured
        </div>
        {showCountdown && (
          <span
            className="shrink-0 font-mono text-[16px] font-semibold tabular-nums text-[#F5D76A]"
            data-testid="featured-countdown"
          >
            {formatCountdown(kickMs!, nowMs)}
          </span>
        )}
      </div>
      {event.league ? (
        <div className="mt-1 truncate text-[11px] uppercase tracking-[0.14em] text-gold/70">
          {event.league}
        </div>
      ) : null}
      <div className="relative mt-2">
        <CrownOrnament />
        {event.home && event.away ? (
          <div className="relative flex max-h-12 items-center justify-center gap-3 overflow-hidden min-[1440px]:max-h-14">
            <TeamMark
              name={event.home}
              kind={kind}
              sport={event.sport}
              size={markSize}
            />
            <div className="min-w-0 max-h-12 overflow-hidden text-center min-[1440px]:max-h-14">
              <div
                className={cn(
                  "line-clamp-1 font-semibold leading-none tracking-tight text-match-ink",
                  nameCls
                )}
                data-match-title
              >
                {event.home}
              </div>
              <div className="text-[11px] font-semibold uppercase leading-none tracking-[0.28em] text-[#C9A227]">
                vs
              </div>
              <div
                className={cn(
                  "line-clamp-1 font-semibold leading-none tracking-tight text-match-ink",
                  nameCls
                )}
                data-match-title
              >
                {event.away}
              </div>
            </div>
            <TeamMark
              name={event.away}
              kind={kind}
              sport={event.sport}
              size={markSize}
            />
          </div>
        ) : (
          <div
            className="relative line-clamp-2 text-center text-[22px] font-semibold leading-tight tracking-tight text-match-ink"
            data-match-title
          >
            {event.match}
          </div>
        )}
      </div>
      <div className="mt-2">
        <InertOneXTwo
          oneXTwo={event.oneXTwo}
          fallback={
            event.odds != null && Number.isFinite(event.odds)
              ? {
                  selection: event.selection,
                  market: event.selection,
                  decimal_odds: event.odds,
                }
              : null
          }
        />
      </div>
      {event.selection ? (
        <div className="mt-1.5 truncate text-[12px] text-muted-foreground">
          {event.selection}
          {event.odds != null && Number.isFinite(event.odds)
            ? ` · ${event.odds.toFixed(2)}`
            : ""}
          {showP ? ` · p_model ${formatPct(event.pModel)}` : ""}
        </div>
      ) : showP ? (
        <div className="mt-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
          p_model {formatPct(event.pModel)}
        </div>
      ) : null}
      {showButtons ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {canAck && (
            <Button
              size="sm"
              variant="gold"
              className="h-8 min-h-0 px-4 text-[12px] font-semibold"
              disabled={mutatorsOff || refreshing || busy}
              onClick={() => onPlaceAck(card)}
            >
              Place-ack
            </Button>
          )}
          {canAbandon && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 min-h-0 px-3 text-[12px]"
              disabled={mutatorsOff || refreshing || busy}
              onClick={() => onAbandon(card)}
            >
              Drop
            </Button>
          )}
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Skills author picks — no place-ack for this row.
        </p>
      )}
    </GoldCard>
  );
}
