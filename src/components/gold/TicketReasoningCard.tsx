import type { ReactNode } from "react";
import { GoldCard } from "@/components/gold/GoldCard";
import { StatusPill } from "@/components/gold/StatusPill";
import { TeamMark } from "@/components/gold/TeamMark";
import { formatKoShort } from "@/components/gold/OsloKoChip";
import { entityKindForSport } from "@/lib/sportPlates";
import {
  ticketReasoningHeader,
  TICKET_REASONING_EMPTY,
  type TicketReasoning,
} from "@/lib/ticketReasoning";
import { cn, formatNokPlain, formatPct } from "@/lib/utils";

function homeFromMatch(match: string): string {
  const parts = (match || "").split(/\s+vs\s+|\s+[–—-]\s+/i);
  return (parts[0] || match || "").trim();
}

function Chip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded border border-[rgba(201,162,39,0.22)] px-1 py-px text-[11px] leading-none text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}

export function TicketReasoningCard({
  items,
}: {
  items: TicketReasoning[];
}) {
  const count = ticketReasoningHeader(items.length);

  return (
    <GoldCard
      className="flex min-h-0 flex-col overflow-hidden"
      data-testid="ticket-reasoning"
    >
      <div className="flex h-[var(--home-panel-head,40px)] shrink-0 items-center justify-between border-b border-[rgba(201,162,39,0.18)] px-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E0B83A]">
          Why these
        </span>
        {count ? (
          <span
            className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground"
            data-testid="ticket-reasoning-count"
          >
            {count}
          </span>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {items.length === 0 ? (
          <p className="px-3 py-2 text-[12px] text-muted-foreground">
            {TICKET_REASONING_EMPTY}
          </p>
        ) : (
          items.map((row) => {
            const crest = homeFromMatch(row.match);
            const ev = row.ev != null && Number.isFinite(row.ev) ? row.ev : null;
            const pModel =
              row.pModel != null && Number.isFinite(row.pModel)
                ? row.pModel
                : null;
            const ko = row.kickoffIso ? formatKoShort(row.kickoffIso) : "";
            return (
              <div
                key={row.betId || `${row.match}|${row.selection}`}
                className="flex h-12 min-h-[44px] max-h-12 shrink-0 items-center gap-2 border-t border-[rgba(201,162,39,0.1)] px-2.5"
              >
                <TeamMark
                  name={crest || row.match}
                  kind={entityKindForSport(row.sport)}
                  sport={row.sport}
                  size={24}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="min-w-0 truncate text-[12px] font-semibold leading-tight text-match-ink"
                      data-match-title
                    >
                      {row.match || "—"}
                    </span>
                    <StatusPill
                      result={row.result}
                      className="shrink-0 scale-90"
                    />
                  </div>
                  <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                    <p className="min-w-0 flex-1 truncate text-[12px] leading-tight text-match-ink">
                      {[
                        row.selection,
                        Number.isFinite(row.odds) && row.odds > 0
                          ? row.odds.toFixed(2)
                          : null,
                        row.stake != null && Number.isFinite(row.stake)
                          ? `${formatNokPlain(row.stake, 0)} NOK`
                          : null,
                        row.why,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {ev != null ? (
                      <Chip
                        className={
                          ev >= 0 ? "text-profit" : "text-loss"
                        }
                      >
                        EV {formatPct(ev)}
                      </Chip>
                    ) : null}
                    {row.cat ? <Chip>cat={row.cat}</Chip> : null}
                    {row.sources.length > 0 ? (
                      <Chip>sources {row.sources.length}</Chip>
                    ) : null}
                    {row.structure ? <Chip>{row.structure}</Chip> : null}
                    {pModel != null ? (
                      <Chip>p_model {pModel.toFixed(2)}</Chip>
                    ) : null}
                    {ko && ko !== "—" ? (
                      <Chip className="border-[rgba(201,162,39,0.42)] text-gold">
                        {ko}
                      </Chip>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </GoldCard>
  );
}
