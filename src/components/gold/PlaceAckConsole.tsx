import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { GoldCard } from "@/components/gold/GoldCard";
import { TeamMark } from "@/components/gold/TeamMark";
import type { ShortlistCard } from "@/lib/capital";
import { entityKindForSport } from "@/lib/sportPlates";
import { isPendingResult } from "@/lib/placeSlip";
import { cn, formatNokPlain, formatPct, isOpenRisk } from "@/lib/utils";

export type PlaceAckConsoleProps = {
  cards: ShortlistCard[];
  staleIds: string[];
  unit: number;
  busyId: string | null;
  mutatorsOff: boolean;
  refreshing: boolean;
  onPlaceAck: (card: ShortlistCard) => void;
  onAbandon: (card: ShortlistCard) => void;
  className?: string;
};

function nearestChip(chips: number[], stake: number): number {
  let best = chips[0];
  let dist = Infinity;
  for (const chip of chips) {
    const d = Math.abs(chip - stake);
    if (d < dist) {
      dist = d;
      best = chip;
    }
  }
  return best;
}

function homeName(match: string): string {
  return (match || "").split(/\s+vs\s+/i)[0] || match;
}

export function PlaceAckConsole({
  cards,
  staleIds,
  unit,
  busyId,
  mutatorsOff,
  refreshing,
  onPlaceAck,
  onAbandon,
  className,
}: PlaceAckConsoleProps) {
  const firstPending = cards.find((c) => isPendingResult(c.result));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    cards.find((c) => c.id === selectedId) || firstPending || cards[0];

  const chips = useMemo(() => {
    const u = Number.isFinite(unit) && unit > 0 ? unit : 10;
    return [u, 2 * u, 5 * u, 10 * u];
  }, [unit]);

  const stake = Number(selected?.stake) || 0;
  const activeChip = nearestChip(chips, stake);
  const showP =
    selected?.pModel != null && Number.isFinite(selected.pModel);

  if (!cards.length) return null;

  const canAck = Boolean(selected?.betId && isPendingResult(selected.result));
  const canAbandon = Boolean(
    selected?.betId && isOpenRisk(selected.result || "")
  );
  const busy = selected?.betId != null && busyId === selected.betId;

  return (
    <GoldCard
      className={cn("flex min-h-0 flex-col overflow-hidden p-3", className)}
      data-testid="place-ack-console"
      aria-label="Place-ack console"
    >
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E0B83A]">
        Manual place
      </div>
      <p className="mt-0.5 text-[10px] text-muted-foreground">
        You place on Norsk Tipping. This only acks the ledger.
      </p>
      {staleIds.length > 0 && (
        <p className="mt-1 text-[11px] text-pending">
          Slip ids not open: {staleIds.join(", ")}
        </p>
      )}
      {selected && (
        <div className="mt-2 flex items-center gap-2">
          <TeamMark
            name={homeName(selected.match)}
            kind={entityKindForSport(selected.sport)}
            sport={selected.sport}
            size={28}
          />
          <div className="min-w-0 flex-1">
            <div
              className="truncate text-[12px] font-semibold text-match-ink"
              data-match-title
            >
              {selected.match}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {selected.selection} · {selected.odds.toFixed(2)} ·{" "}
              {formatNokPlain(selected.stake, 0)} NOK
            </div>
          </div>
        </div>
      )}
      <div
        className="mt-2 flex flex-wrap gap-1 pointer-events-none"
        aria-disabled="true"
      >
        {chips.map((chip) => (
          <span
            key={chip}
            className={cn(
              "rounded-lg border px-2 py-1 font-mono text-[11px] tabular-nums",
              chip === activeChip
                ? "border-gold bg-gold text-ink"
                : "border-[rgba(201,162,39,0.22)] text-muted-foreground"
            )}
          >
            {formatNokPlain(chip)} NOK
          </span>
        ))}
      </div>
      {showP && (
        <div className="mt-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
          p_model {formatPct(selected.pModel)}
        </div>
      )}
      {selected && (
        <div className="mt-2 flex gap-1.5">
          <Button
            size="sm"
            variant="gold"
            className="h-8 min-h-0 flex-1 px-3 text-[12px] font-semibold"
            disabled={refreshing || busy || !canAck}
            onClick={() => onPlaceAck(selected)}
          >
            Place-ack
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 min-h-0 px-3 text-[12px]"
            disabled={mutatorsOff || refreshing || busy || !canAbandon}
            onClick={() => onAbandon(selected)}
          >
            Drop
          </Button>
        </div>
      )}
      <div className="mt-2 min-h-0 flex-1 overflow-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="px-1 py-1 text-left font-medium">Match</th>
              <th className="px-1 py-1 text-right font-medium">Odds</th>
              <th className="w-[88px] px-1 py-1" />
            </tr>
          </thead>
          <tbody>
            {cards.map((c) => {
              const rowAck = Boolean(c.betId && isPendingResult(c.result));
              const rowDrop = Boolean(c.betId && isOpenRisk(c.result || ""));
              const rowBusy = busyId === c.betId;
              const on = selected?.id === c.id;
              return (
                <tr
                  key={c.id}
                  className={cn(
                    "h-[36px] cursor-pointer border-t border-[rgba(201,162,39,0.16)]",
                    on && "bg-white/[0.03]"
                  )}
                  onClick={() => setSelectedId(c.id)}
                >
                  <td
                    className="max-w-[140px] truncate px-1 text-match-ink"
                    data-match-title
                  >
                    {c.match}
                  </td>
                  <td className="px-1 text-right font-mono tabular-nums">
                    {c.odds.toFixed(2)}
                  </td>
                  <td className="px-1 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm"
                        variant="gold"
                        className="h-6 min-h-0 px-2 text-[11px]"
                        disabled={refreshing || rowBusy || !rowAck}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlaceAck(c);
                        }}
                      >
                        Place-ack
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 min-h-0 px-2 text-[11px]"
                        disabled={
                          mutatorsOff || refreshing || rowBusy || !rowDrop
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onAbandon(c);
                        }}
                      >
                        Drop
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </GoldCard>
  );
}
