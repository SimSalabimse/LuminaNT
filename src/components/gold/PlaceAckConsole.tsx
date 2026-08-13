import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { GoldCard } from "@/components/gold/GoldCard";
import type { ShortlistCard } from "@/lib/capital";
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

export function PlaceAckConsole({
  cards,
  staleIds,
  unit,
  busyId,
  mutatorsOff,
  refreshing,
  onPlaceAck,
  onAbandon,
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

  return (
    <GoldCard
      className="flex min-h-0 flex-col overflow-hidden p-3"
      data-testid="place-ack-console"
      aria-label="Place-ack console"
    >
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold/80">
        Place-ack
      </div>
      {staleIds.length > 0 && (
        <p className="mt-1 text-[11px] text-pending">
          Slip ids not open: {staleIds.join(", ")}
        </p>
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
              const canAck = Boolean(c.betId && isPendingResult(c.result));
              const canAbandon = Boolean(c.betId && isOpenRisk(c.result || ""));
              const busy = busyId === c.betId;
              const on = selected?.id === c.id;
              return (
                <tr
                  key={c.id}
                  className={cn(
                    "h-[30px] cursor-pointer border-t border-[rgba(201,162,39,0.16)]",
                    on && "bg-white/[0.03]"
                  )}
                  onClick={() => setSelectedId(c.id)}
                >
                  <td className="max-w-[140px] truncate px-1">{c.match}</td>
                  <td className="px-1 text-right font-mono tabular-nums">
                    {c.odds.toFixed(2)}
                  </td>
                  <td className="px-1 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm"
                        variant="gold"
                        className="h-6 min-h-0 px-2 text-[11px]"
                        disabled={mutatorsOff || refreshing || busy || !canAck}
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
                          mutatorsOff || refreshing || busy || !canAbandon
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
