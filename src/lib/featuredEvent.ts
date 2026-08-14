/**
 * Home featured-event picker — join only, never invents a match or a ticket.
 */
import type { ShortlistCard } from "@/lib/capital";
import { extract1x2, PRIMARY_MARKET_RE } from "@/lib/odds";
import { isPendingResult } from "@/lib/placeSlip";
import { isOpenRisk } from "@/lib/utils";
import type { Bet, OddsLine } from "@/types";

export type FeaturedSource = "place_these" | "collection" | "open_ticket";

export type FeaturedEvent = {
  source: FeaturedSource;
  match: string;
  home?: string;
  away?: string;
  sport?: string;
  league?: string;
  kickoff?: string;
  kickoffIso?: string;
  betId?: string | null;
  selection?: string;
  odds?: number | null;
  stake?: number | null;
  /** Join-only. Never render on the featured card (D9). */
  ev?: number | null;
  pModel?: number | null;
  result?: string | null;
  eventId?: string | null;
  oneXTwo: { one?: OddsLine; draw?: OddsLine; two?: OddsLine };
};

export function canAckFeatured(ev: FeaturedEvent, bets: Bet[]): boolean {
  if (!ev.betId) return false;
  const book = bets.find((b) => String(b.bet_id) === String(ev.betId));
  return !!book && isPendingResult(book.result);
}

export function canAbandonFeatured(ev: FeaturedEvent, bets: Bet[]): boolean {
  if (!ev.betId) return false;
  const book = bets.find((b) => String(b.bet_id) === String(ev.betId));
  return !!book && isOpenRisk(book.result);
}

/** Same ledger join as Dashboard.tsx: betId, else lowercase match+selection. */
function resolveLedger(card: ShortlistCard, bets: Bet[]): Bet | undefined {
  return (
    (card.betId && bets.find((b) => b.bet_id === card.betId)) ||
    bets.find(
      (b) =>
        (b.match || "").toLowerCase() === card.match.toLowerCase() &&
        (b.selection || "").toLowerCase() === card.selection.toLowerCase()
    )
  );
}

/** trim, lower, collapse spaces, en-dash/hyphen → vs */
function normalizeMatchKey(s: string): string {
  return (s || "")
    .trim()
    .toLowerCase()
    .replace(/[–—−-]/g, " vs ")
    .replace(/\s+/g, " ")
    .replace(/(?:\s*vs\s*)+/g, " vs ")
    .trim();
}

/** 2 sides on vs / dash; otherwise {}. */
export function splitSides(match?: string): { home?: string; away?: string } {
  const parts = (match || "")
    .split(/\s+vs\s+|\s+[–—-]\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length !== 2) return {};
  return { home: parts[0], away: parts[1] };
}

function sidesOf(
  match: string,
  head?: Pick<OddsLine, "home" | "away">
): { home?: string; away?: string } {
  const split = splitSides(match);
  const home = (head?.home || "").trim() || split.home;
  const away = (head?.away || "").trim() || split.away;
  return { home, away };
}

function nonEmptyStr(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t || undefined;
}

function linesWithSides(
  lines: OddsLine[],
  sides: { home?: string; away?: string }
): OddsLine[] {
  const home = (sides.home || "").trim();
  const away = (sides.away || "").trim();
  if (!home && !away) return lines;
  return lines.map((l) => ({
    ...l,
    home: (l.home || "").trim() || home,
    away: (l.away || "").trim() || away,
  }));
}

function oneXTwoFrom(
  lines: OddsLine[],
  sides: { home?: string; away?: string }
) {
  return lines.length ? extract1x2(linesWithSides(lines, sides)) : {};
}

function oneXTwoEmpty(oneXTwo: FeaturedEvent["oneXTwo"]): boolean {
  return !oneXTwo.one && !oneXTwo.draw && !oneXTwo.two;
}

function parseKickoffMs(iso: string): number | null {
  if (!iso) return null;
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
  const withTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(normalized)
    ? normalized
    : `${normalized}+02:00`;
  const t = Date.parse(withTz);
  return Number.isFinite(t) ? t : null;
}

function lineKickoffMs(line: OddsLine): number | null {
  return parseKickoffMs(line.kickoff_iso || line.kickoff);
}

function eventLinesById(
  collection: OddsLine[],
  eventId: string
): OddsLine[] {
  return collection.filter((l) => l.event_id === eventId);
}

function eventLinesByMatch(
  collection: OddsLine[],
  match: string
): OddsLine[] {
  const key = normalizeMatchKey(match);
  if (!key) return [];
  return collection.filter((l) => {
    const byMatch = normalizeMatchKey(l.match);
    const bySides = normalizeMatchKey(`${l.home} vs ${l.away}`);
    return byMatch === key || bySides === key;
  });
}

function attachCollection(ledger: Bet, collection: OddsLine[]): OddsLine[] {
  const raw = ledger.event_id;
  const eid = raw == null ? "" : String(raw).trim();
  if (eid) {
    const byId = eventLinesById(collection, eid);
    if (byId.length) return byId;
  }
  return eventLinesByMatch(collection, ledger.match || "");
}

function groupCollection(lines: OddsLine[]): OddsLine[][] {
  const groups = new Map<string, OddsLine[]>();
  for (const line of lines) {
    const key =
      (line.event_id || "").trim() || normalizeMatchKey(line.match) || "evt";
    const list = groups.get(key);
    if (list) list.push(line);
    else groups.set(key, [line]);
  }
  return Array.from(groups.values());
}

function groupKickoffMs(lines: OddsLine[]): number | null {
  for (const line of lines) {
    const ms = lineKickoffMs(line);
    if (ms != null) return ms;
  }
  return null;
}

function groupMatchName(lines: OddsLine[]): string {
  return lines[0]?.match || "";
}

function featuredFromPlace(
  card: ShortlistCard,
  ledger: Bet,
  collectionLines: OddsLine[]
): FeaturedEvent {
  const head = collectionLines[0];
  const match = ledger.match || card.match;
  const sides = sidesOf(match, head);
  const ledgerEvent =
    ledger.event_id == null ? "" : String(ledger.event_id).trim();
  return {
    source: "place_these",
    match,
    home: sides.home,
    away: sides.away,
    sport: head?.sport || ledger.sport || undefined,
    league: head?.league || undefined,
    kickoff: head?.kickoff || undefined,
    kickoffIso: head?.kickoff_iso || undefined,
    betId: card.betId || ledger.bet_id || null,
    selection: card.selection || ledger.selection || undefined,
    odds: Number.isFinite(card.odds) ? card.odds : ledger.decimal_odds,
    stake: ledger.stake_nok || card.stake || null,
    ev: card.ev,
    pModel: card.pModel,
    result: ledger.result ?? null,
    eventId: head?.event_id || ledgerEvent || null,
    oneXTwo: oneXTwoFrom(collectionLines, sides),
  };
}

function featuredFromCollection(lines: OddsLine[]): FeaturedEvent {
  const primary =
    lines.find((l) => PRIMARY_MARKET_RE.test(l.market || "")) ?? lines[0];
  const sides = sidesOf(primary.match, primary);
  const oneXTwo = oneXTwoFrom(lines, sides);
  const useFallback = oneXTwoEmpty(oneXTwo);
  return {
    source: "collection",
    match: primary.match,
    home: sides.home,
    away: sides.away,
    sport: primary.sport || undefined,
    league: primary.league || undefined,
    kickoff: primary.kickoff || undefined,
    kickoffIso: primary.kickoff_iso || undefined,
    betId: null,
    eventId: primary.event_id || null,
    selection: useFallback
      ? primary.selection || primary.selection_label || undefined
      : undefined,
    odds:
      useFallback && Number.isFinite(primary.decimal_odds)
        ? primary.decimal_odds
        : undefined,
    oneXTwo,
  };
}

function featuredFromTicket(bet: Bet, collection: OddsLine[]): FeaturedEvent {
  const lines = attachCollection(bet, collection);
  const head = lines[0];
  const sides = sidesOf(bet.match, head);
  const kickoff = nonEmptyStr(head?.kickoff) || nonEmptyStr(bet.kickoff);
  const kickoffIso =
    nonEmptyStr(head?.kickoff_iso) || nonEmptyStr(bet.kickoff_iso);
  const eventId =
    nonEmptyStr(head?.event_id) ||
    (bet.event_id == null ? null : String(bet.event_id));
  return {
    source: "open_ticket",
    match: bet.match,
    home: sides.home,
    away: sides.away,
    sport: head?.sport || bet.sport || undefined,
    league: head?.league || undefined,
    kickoff,
    kickoffIso,
    betId: bet.bet_id,
    selection: bet.selection || undefined,
    odds: Number.isFinite(bet.decimal_odds) ? bet.decimal_odds : null,
    stake: Number.isFinite(bet.stake_nok) ? bet.stake_nok : null,
    result: bet.result ?? null,
    eventId,
    oneXTwo: oneXTwoFrom(lines, sides),
  };
}

/**
 * First unacked PLACE_THESE (isPendingResult on ledger), else soonest
 * collection kickoff ≥ now−5min, else soonest openBook by date, else null.
 */
export function pickFeaturedEvent(
  placeCards: ShortlistCard[],
  bets: Bet[],
  collection: OddsLine[],
  openBook?: Bet[],
  now: Date = new Date()
): FeaturedEvent | null {
  for (const card of placeCards) {
    const ledger = resolveLedger(card, bets);
    if (!ledger || !isPendingResult(ledger.result)) continue;
    return featuredFromPlace(card, ledger, attachCollection(ledger, collection));
  }

  const cutoff = now.getTime() - 5 * 60 * 1000;
  const upcoming = groupCollection(collection)
    .map((lines) => ({ lines, ms: groupKickoffMs(lines) }))
    .filter((g): g is { lines: OddsLine[]; ms: number } => g.ms != null && g.ms >= cutoff)
    .sort((a, b) => {
      if (a.ms !== b.ms) return a.ms - b.ms;
      return groupMatchName(a.lines).localeCompare(groupMatchName(b.lines));
    });
  if (upcoming[0]) return featuredFromCollection(upcoming[0].lines);

  const tickets = (openBook ?? bets.filter((b) => isOpenRisk(b.result)))
    .filter((b) => isOpenRisk(b.result))
    .sort((a, b) => {
      const d = (a.date || "").localeCompare(b.date || "");
      if (d) return d;
      return (a.match || "").localeCompare(b.match || "");
    });
  if (tickets[0]) return featuredFromTicket(tickets[0], collection);

  return null;
}
