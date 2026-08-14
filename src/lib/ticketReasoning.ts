import type { ShortlistCard } from "@/lib/capital";
import { calendarDayInTz } from "@/lib/analytics";
import { parseCat, parseEvFromNotes, parseSources } from "@/lib/notesTokens";
import {
  isConfirmedPlacedResult,
  isPendingResult,
  kickoffLabel,
  resolveLedger,
} from "@/lib/placeSlip";
import { firstNotesSentence, ticketInsight } from "@/components/gold/TicketCard";
import type { Bet, ReasoningChain } from "@/types";

export const TICKET_REASONING_CAP = 4;

export const TICKET_REASONING_EMPTY =
  "No PLACE_THESE, Pending, or today's Confirmed tickets on this snapshot.";

export const TICKET_REASONING_NO_WHY = "No reasoning on this snapshot.";

export type TicketReasoning = {
  betId: string;
  match: string;
  selection: string;
  result: string;
  sport?: string;
  odds: number;
  stake?: number;
  ev?: number | null;
  cat?: string | null;
  sources: string[];
  kickoffIso?: string | null;
  structure?: string;
  pModel?: number | null;
  why: string;
};

export function ticketReasoningHeader(
  n: number,
  cap = TICKET_REASONING_CAP
): string | null {
  if (n <= 0) return null;
  return `${n} of ${cap}`;
}

export function isTodayOslo(bet: Bet, now: Date = new Date()): boolean {
  const today = calendarDayInTz(now);
  const upd = String(bet.updated_at || "").slice(0, 10);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(upd)
    ? upd
    : String(bet.date || "").slice(0, 10);
  return day === today;
}

function parsePModel(notes: string | null | undefined): number | null {
  const s = notes || "";
  if (!s) return null;
  const m = s.match(/\bp_model\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function finiteOrNull(n: number | null | undefined): number | null {
  return n != null && Number.isFinite(n) ? n : null;
}

function whyText(
  bet: Bet | undefined,
  card: ShortlistCard | undefined,
  chains: ReasoningChain[] | null | undefined
): string {
  if (bet) {
    const insight = ticketInsight(bet, chains);
    if (insight) return insight;
  }
  if (card?.notes) {
    const sentence = firstNotesSentence(card.notes);
    if (sentence) return sentence;
  }
  return TICKET_REASONING_NO_WHY;
}

function kickoffIsoOf(bet: Bet | undefined): string | null {
  if (!bet) return null;
  const iso = typeof bet.kickoff_iso === "string" ? bet.kickoff_iso.trim() : "";
  if (iso) return iso;
  const ko = typeof bet.kickoff === "string" ? bet.kickoff.trim() : "";
  if (ko) return ko;
  return kickoffLabel(bet);
}

function toRow(
  card: ShortlistCard | undefined,
  bet: Bet | undefined,
  chains: ReasoningChain[] | null | undefined
): TicketReasoning {
  const notes = [card?.notes, bet?.notes].filter(Boolean).join(" ");
  const evCard = finiteOrNull(card?.ev);
  const ev = evCard ?? parseEvFromNotes(notes);
  const pModel = finiteOrNull(card?.pModel) ?? parsePModel(notes);
  const oddsCard = card != null && Number.isFinite(card.odds) ? card.odds : NaN;
  const oddsBet =
    bet != null && Number.isFinite(bet.decimal_odds) ? bet.decimal_odds : NaN;
  const odds = Number.isFinite(oddsCard)
    ? oddsCard
    : Number.isFinite(oddsBet)
      ? oddsBet
      : 0;
  const stakeCard = card != null && Number.isFinite(card.stake) ? card.stake : NaN;
  const stakeBet =
    bet != null && Number.isFinite(bet.stake_nok) ? bet.stake_nok : NaN;
  const stake = Number.isFinite(stakeBet)
    ? stakeBet
    : Number.isFinite(stakeCard)
      ? stakeCard
      : undefined;
  const market = String(bet?.market_type || "").trim();
  return {
    betId: String(bet?.bet_id || card?.betId || card?.id || ""),
    match: bet?.match || card?.match || "",
    selection: bet?.selection || card?.selection || "",
    result: bet?.result || card?.result || "Pending",
    sport: (bet?.sport || card?.sport || "").trim() || undefined,
    odds,
    stake,
    ev,
    cat: parseCat(notes),
    sources: parseSources(notes),
    kickoffIso: kickoffIsoOf(bet),
    structure: market || "Single",
    pModel,
    why: whyText(bet, card, chains),
  };
}

function placeCardEligible(
  ledger: Bet | undefined,
  now: Date
): boolean {
  if (!ledger) return true;
  if (isPendingResult(ledger.result)) return true;
  return (
    isConfirmedPlacedResult(ledger.result) && isTodayOslo(ledger, now)
  );
}

export function buildTicketReasoning(
  place: ShortlistCard[],
  bets: Bet[],
  chains: ReasoningChain[] | null | undefined,
  now: Date = new Date()
): TicketReasoning[] {
  const out: TicketReasoning[] = [];
  const seen = new Set<string>();

  const remember = (row: TicketReasoning) => {
    if (out.length >= TICKET_REASONING_CAP) return;
    const key = row.betId || `${row.match}|${row.selection}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(row);
  };

  for (const card of place) {
    if (out.length >= TICKET_REASONING_CAP) break;
    const ledger = resolveLedger(card, bets);
    if (!placeCardEligible(ledger, now)) continue;
    remember(toRow(card, ledger, chains));
  }

  for (const bet of bets) {
    if (out.length >= TICKET_REASONING_CAP) break;
    if (!isPendingResult(bet.result)) continue;
    remember(toRow(undefined, bet, chains));
  }

  for (const bet of bets) {
    if (out.length >= TICKET_REASONING_CAP) break;
    if (!isConfirmedPlacedResult(bet.result) || !isTodayOslo(bet, now)) continue;
    remember(toRow(undefined, bet, chains));
  }

  return out;
}
