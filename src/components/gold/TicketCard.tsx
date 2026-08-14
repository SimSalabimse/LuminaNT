import type { Bet, ReasoningChain } from "@/types";
import { GoldCard } from "@/components/gold/GoldCard";
import { StatusPill } from "@/components/gold/StatusPill";
import { marketFamilyLabel } from "@/lib/markets";
import { colorForSport } from "@/lib/palette";
import { scrubDebugText } from "@/lib/presentation";
import {
  resolveReasoningChain,
  simpleModeSummary,
} from "@/lib/resolveReasoningChain";
import { cn, formatNokPlain, formatPlDisplay } from "@/lib/utils";

export const TICKET_CARD_H = 88;
export const TICKET_CARD_INSIGHT_H = 112;

export function ticketCardHeight(insight?: string | null): number {
  return insight ? TICKET_CARD_INSIGHT_H : TICKET_CARD_H;
}

export function firstNotesSentence(notes: string): string | null {
  const raw = scrubDebugText(String(notes || "")).trim();
  if (!raw) return null;
  const m = raw.match(/^[^.!?\n]+[.!?]?/);
  const s = (m ? m[0] : raw).trim();
  if (!s) return null;
  return s.length > 160 ? `${s.slice(0, 159)}…` : s;
}

/** D24: chain one-liner, else first notes sentence. Omit when neither exists. */
export function ticketInsight(
  bet: Bet,
  chains: ReasoningChain[] | null | undefined
): string | null {
  const chain = resolveReasoningChain(chains, {
    betId: bet.bet_id,
    match: bet.match,
    selection: bet.selection,
    day: bet.date,
    reasoningChainId:
      bet.reasoning_chain_id != null ? String(bet.reasoning_chain_id) : null,
  });
  if (chain) {
    const s = simpleModeSummary(chain).trim();
    if (s) return s.length > 160 ? `${s.slice(0, 159)}…` : s;
  }
  return firstNotesSentence(bet.notes || "");
}

function familyLabel(bet: Bet): string {
  const extra = String(bet.league || bet.competition || "").trim();
  if (extra) return extra;
  const fam = (bet.market_family || "").trim();
  if (fam) return fam;
  const raw = (bet.market_type || "").trim();
  return raw ? marketFamilyLabel(raw) : "";
}

export function TicketCard({
  bet,
  selected,
  insight,
  onSelect,
}: {
  bet: Bet;
  selected?: boolean;
  insight?: string | null;
  onSelect: () => void;
}) {
  const sport = (bet.sport || "").trim();
  const family = familyLabel(bet);
  const pl = formatPlDisplay(bet.result, bet.p_l_nok);
  const tick = colorForSport(sport);
  const odds = Number(bet.decimal_odds);
  const oddsText = Number.isFinite(odds) ? odds.toFixed(2) : "—";

  return (
    <GoldCard
      hero={selected}
      role="button"
      tabIndex={0}
      aria-selected={!!selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "relative flex h-full cursor-pointer overflow-hidden px-3 py-2 transition-[border-color,box-shadow] duration-180",
        selected && "border-gold-hot/70"
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-2 left-1.5 w-1 rounded-full"
        style={{ backgroundColor: tick }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pl-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {sport || "—"}
              </span>
              {family ? (
                <>
                  <span className="mx-1 text-hairline">·</span>
                  <span>{family}</span>
                </>
              ) : null}
            </div>
            <div className="truncate text-[13px] font-medium leading-snug">
              {bet.match || "—"}
            </div>
          </div>
          <StatusPill result={bet.result} className="shrink-0" />
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-[12px] tabular-nums">
          <span title="Odds">{oddsText}</span>
          <span title="Stake">
            {formatNokPlain(bet.stake_nok)}
            <span className="ml-0.5 font-sans text-[10px] text-muted-foreground">
              NOK
            </span>
          </span>
          <span
            className="max-w-[10rem] truncate font-sans text-[12px] text-muted-foreground"
            title={bet.selection}
          >
            {bet.selection || "—"}
          </span>
          <span className={cn("ml-auto font-medium", pl.className)}>
            {pl.text}
            {!pl.pending && (
              <span className="ml-0.5 font-sans text-[10px] font-normal text-muted-foreground">
                NOK
              </span>
            )}
          </span>
        </div>
        {insight ? (
          <p className="truncate text-[11px] leading-snug text-muted-foreground">
            {insight}
          </p>
        ) : null}
        <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <span>{bet.date || "—"}</span>
          <span className="truncate">{bet.bet_id}</span>
          <span className="ml-auto font-sans text-gold/80">View analysis</span>
        </div>
      </div>
    </GoldCard>
  );
}
