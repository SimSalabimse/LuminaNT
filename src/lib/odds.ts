/**
 * NT Oddsen collection helpers — structured JSON → table lines.
 * Separate from placed bets (ledger).
 */
import type {
  OddsCollection,
  OddsEvent,
  OddsFilters,
  OddsLine,
  OddsTimeWindow,
  OddsWindow,
} from "@/types";
import { normalizeDeskRunEvents } from "@/lib/deskRunEvents";

export function emptyOddsFilters(): OddsFilters {
  return {
    search: "",
    sports: [],
    leagues: [],
    timeWindow: "all",
    minOdds: "",
    maxOdds: "",
    markets: [],
  };
}

function slugPart(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48);
}

export function selectionLabel(market: string, outcome: string): string {
  const m = (market || "").trim();
  const o = (outcome || "").trim();
  if (!m) return o;
  // Hub-style: market is "Vinner" → "Vinner: Team"
  if (/^vinner/i.test(m) || m.toLowerCase() === "hub") {
    return `Vinner: ${o}`;
  }
  return `${m}: ${o}`;
}

export function flattenEvents(events: OddsEvent[]): OddsLine[] {
  const lines: OddsLine[] = [];
  for (const ev of events) {
    const eventId = String(ev.idfoevent || slugPart(ev.event) || "evt");
    const match = (ev.event || `${ev.home} vs ${ev.away}`).replace(/\s*-\s*/g, " vs ");
    for (const mk of ev.markets || []) {
      for (const out of mk.outcomes || []) {
        const odds = Number(out.odds);
        if (!Number.isFinite(odds) || odds <= 1) continue;
        const sel = selectionLabel(mk.market, out.outcome);
        const id = `${eventId}|${slugPart(mk.market)}|${slugPart(out.outcome)}|${odds}`;
        lines.push({
          id,
          event_id: eventId,
          match,
          home: ev.home || "",
          away: ev.away || "",
          sport: ev.sport || "unknown",
          league: ev.competition || "",
          kickoff: ev.kickoff || "",
          kickoff_iso: ev.kickoff_iso || "",
          market: mk.market || "",
          selection: out.outcome || "",
          selection_label: sel,
          decimal_odds: odds,
          implied_prob: odds > 1 ? 1 / odds : 0,
          sport_source: ev.sport_source,
          sport_confidence: ev.sport_confidence,
        });
      }
    }
  }
  return lines;
}

/** Stable key: event_id|market|selection (NOT odds). Keep first occurrence (source order). */
export function dedupeOddsLines(lines: OddsLine[]): OddsLine[] {
  const seen = new Set<string>();
  const out: OddsLine[] = [];
  for (const line of lines) {
    const key = `${line.event_id}|${line.market}|${line.selection}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

export function parseOddsStructuredJson(
  raw: string,
  meta?: {
    source?: string;
    collected_at?: string | null;
  }
): OddsCollection {
  const loaded_at = new Date().toISOString();
  let events: OddsEvent[] = [];
  try {
    const parsed = JSON.parse(raw || "[]");
    if (Array.isArray(parsed)) {
      events = parsed as OddsEvent[];
    } else if (parsed && Array.isArray(parsed.events)) {
      events = parsed.events as OddsEvent[];
    }
  } catch {
    events = [];
  }
  const lines = dedupeOddsLines(flattenEvents(events));
  const n_events = new Set(lines.map((l) => l.event_id)).size;
  return {
    source: meta?.source || "odds_structured.json",
    collected_at: meta?.collected_at ?? null,
    loaded_at,
    n_events,
    n_lines: lines.length,
    events,
    lines,
  };
}

export function emptyOddsCollection(): OddsCollection {
  return {
    source: "",
    collected_at: null,
    loaded_at: new Date().toISOString(),
    n_events: 0,
    n_lines: 0,
    events: [],
    lines: [],
  };
}

/** Parse kickoff; naive strings get +02:00 (not local). Format with Europe/Oslo. */
export function parseOddsKickoffMs(line: {
  kickoff?: string;
  kickoff_iso?: string;
}): number | null {
  const iso = line.kickoff_iso || line.kickoff;
  if (!iso) return null;
  // "2026-07-18 12:30" or ISO
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T");
  const withTz =
    /[zZ]|[+-]\d{2}:\d{2}$/.test(normalized) ? normalized : `${normalized}+02:00`;
  const t = Date.parse(withTz);
  return Number.isFinite(t) ? t : null;
}

function parseKickoffMs(line: OddsLine): number | null {
  return parseOddsKickoffMs(line);
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function inTimeWindow(line: OddsLine, window: OddsTimeWindow, now = new Date()): boolean {
  if (window === "all") return true;
  const ms = parseKickoffMs(line);
  if (ms == null) return false;
  const kick = new Date(ms);
  const today0 = startOfLocalDay(now);
  const tomorrow0 = new Date(today0);
  tomorrow0.setDate(tomorrow0.getDate() + 1);
  const dayAfter0 = new Date(tomorrow0);
  dayAfter0.setDate(dayAfter0.getDate() + 1);

  if (window === "next_3h") {
    const end = now.getTime() + 3 * 60 * 60 * 1000;
    return ms >= now.getTime() - 5 * 60 * 1000 && ms <= end;
  }
  if (window === "today") {
    return kick >= today0 && kick < tomorrow0;
  }
  if (window === "tomorrow") {
    return kick >= tomorrow0 && kick < dayAfter0;
  }
  if (window === "today_tomorrow") {
    return kick >= today0 && kick < dayAfter0;
  }
  return true;
}

export function filterOddsLines(lines: OddsLine[], f: OddsFilters): OddsLine[] {
  const q = (f.search || "").trim().toLowerCase();
  const minO = f.minOdds ? Number(f.minOdds) : null;
  const maxO = f.maxOdds ? Number(f.maxOdds) : null;

  return lines.filter((line) => {
    if (f.sports.length && !f.sports.includes(line.sport)) return false;
    if (f.leagues.length && !f.leagues.includes(line.league)) return false;
    if (f.markets.length && !f.markets.includes(line.market)) return false;
    if (minO != null && Number.isFinite(minO) && line.decimal_odds < minO) return false;
    if (maxO != null && Number.isFinite(maxO) && line.decimal_odds > maxO) return false;
    if (!inTimeWindow(line, f.timeWindow)) return false;
    if (q) {
      const hay = [
        line.match,
        line.selection_label,
        line.market,
        line.sport,
        line.league,
        line.home,
        line.away,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function uniqueOddsField(lines: OddsLine[], field: keyof OddsLine): string[] {
  const set = new Set<string>();
  for (const l of lines) {
    const v = String(l[field] || "").trim();
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/** Format kickoff for table: time only if today, else date + time. Local day — not Oslo. */
export function formatKickoffDisplay(
  line: OddsLine,
  now = new Date()
): { primary: string; secondary?: string } {
  const ms = parseKickoffMs(line);
  if (ms == null) {
    return { primary: line.kickoff || "—" };
  }
  const d = new Date(ms);
  const time = d.toLocaleTimeString("nb-NO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const today0 = startOfLocalDay(now);
  const tomorrow0 = new Date(today0);
  tomorrow0.setDate(tomorrow0.getDate() + 1);
  if (d >= today0 && d < tomorrow0) {
    return { primary: time, secondary: "Today" };
  }
  const date = d.toLocaleDateString("nb-NO", {
    day: "2-digit",
    month: "short",
  });
  return { primary: time, secondary: date };
}

/**
 * Kickoff in Europe/Oslo. Do not use formatKickoffDisplay and label it Oslo
 * (that helper is local midnight + +02:00 fallback).
 */
export function formatOsloKickoff(
  line: { kickoff?: string; kickoff_iso?: string },
  now: Date = new Date()
): { primary: string; secondary?: string } {
  const ms = parseOddsKickoffMs(line);
  if (ms == null) {
    return { primary: line.kickoff || "—" };
  }
  const d = new Date(ms);
  const time = d.toLocaleTimeString("nb-NO", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const day = d.toLocaleDateString("en-CA", { timeZone: "Europe/Oslo" });
  const today = now.toLocaleDateString("en-CA", { timeZone: "Europe/Oslo" });
  if (day === today) {
    return { primary: time, secondary: "Today" };
  }
  const date = d.toLocaleDateString("nb-NO", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "short",
  });
  return { primary: time, secondary: date };
}

export function sortOddsLines(
  lines: OddsLine[],
  col: string,
  desc: boolean
): OddsLine[] {
  const dir = desc ? -1 : 1;
  const sorted = [...lines];
  sorted.sort((a, b) => {
    let cmp = 0;
    switch (col) {
      case "kickoff": {
        const am = parseKickoffMs(a) ?? 0;
        const bm = parseKickoffMs(b) ?? 0;
        cmp = am - bm;
        break;
      }
      case "sport":
        cmp = a.sport.localeCompare(b.sport) || a.league.localeCompare(b.league);
        break;
      case "match":
        cmp = a.match.localeCompare(b.match);
        break;
      case "selection":
        cmp = a.selection_label.localeCompare(b.selection_label);
        break;
      case "odds":
        cmp = a.decimal_odds - b.decimal_odds;
        break;
      case "implied":
        cmp = a.implied_prob - b.implied_prob;
        break;
      default:
        cmp = a.match.localeCompare(b.match);
    }
    return cmp * dir;
  });
  return sorted;
}

/** Board presentation mode: one row per match (default) or flat lines. Session-only. */
export type OddsBoardMode = "matches" | "lines";

/** One match row for match-grouped odds board (primary line + siblings). */
export type OddsMatchRow = {
  event_id: string;
  match: string;
  home: string;
  away: string;
  sport: string;
  league: string;
  kickoff: string;
  kickoff_iso: string;
  /** Primary line used for odds column + default selection */
  primary: OddsLine;
  /** All lines for this event (after global filter), sorted by market then odds */
  lines: OddsLine[];
  marketCount: number;
  lineCount: number;
};

/** Prefer match-winner style markets as the board primary line. Shared with extract1x2. */
export const PRIMARY_MARKET_RE = /vinner|1x2|match\s*winner|match result/i;

export type OneXTwoLines = {
  one?: OddsLine;
  draw?: OddsLine;
  two?: OddsLine;
};

function normOutcome(s: string): string {
  return (s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Primary-market 1/X/2 legs only. Missing slot is omitted (do not invent a line).
 * Callers must pass one event's lines — this does not group by match.
 */
export function extract1x2(lines: OddsLine[]): OneXTwoLines {
  const out: OneXTwoLines = {};
  for (const line of lines) {
    if (!PRIMARY_MARKET_RE.test(line.market || "")) continue;
    const sel = normOutcome(line.selection);
    if (!sel) continue;
    let slot: keyof OneXTwoLines | null = null;
    if (
      sel === "1" ||
      sel === "home" ||
      sel === "hjemme" ||
      sel === "hjemmeseier"
    ) {
      slot = "one";
    } else if (sel === "x" || sel === "uavgjort" || sel === "draw") {
      slot = "draw";
    } else if (
      sel === "2" ||
      sel === "away" ||
      sel === "borte" ||
      sel === "borteseier"
    ) {
      slot = "two";
    } else if (line.home && sel === normOutcome(line.home)) {
      slot = "one";
    } else if (line.away && sel === normOutcome(line.away)) {
      slot = "two";
    }
    if (slot && !out[slot]) out[slot] = line;
  }
  return out;
}

/** Snapshot fields the Odds stale IIFE reads. */
export type CollectionStaleSnapshot = {
  odds_window?: OddsWindow | null;
  odds_collected_at?: string | null;
  desk_run_events?: Array<Record<string, unknown>> | null;
};

/**
 * Why this-run collection is stale, or null. Extracted from Odds.tsx (same strings).
 */
export function collectionStaleReason(
  snapshot: CollectionStaleSnapshot | null | undefined,
  now: Date = new Date()
): string | null {
  if (!snapshot) return null;
  const today = now.toLocaleDateString("en-CA", {
    timeZone: "Europe/Oslo",
  });
  const day = snapshot.odds_window?.day;
  if (day && String(day) < today) {
    return "Stale collection";
  }
  const to = snapshot.odds_window?.to;
  if (day && String(day) === today && to && /^\d{1,2}:\d{2}/.test(String(to))) {
    const clock = now.toLocaleTimeString("en-GB", {
      timeZone: "Europe/Oslo",
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
    if (clock > String(to).slice(0, 5)) {
      return "Window ended";
    }
  }
  const collects = normalizeDeskRunEvents(snapshot.desk_run_events).filter(
    (e) => e.stage === "collect" && e.ts
  );
  const lastCollect = collects[collects.length - 1];
  const collectedAt = snapshot.odds_collected_at;
  if (
    lastCollect?.ts &&
    collectedAt &&
    Date.parse(collectedAt) + 1000 < Date.parse(lastCollect.ts)
  ) {
    return "Stale vs desk-run";
  }
  return null;
}

/**
 * Group filtered/sorted lines by event into match rows with a primary line.
 * Primary: first line whose market matches winner-style regex, else first in group order.
 * Match rows sorted by primary kickoff, then match name.
 */
export function groupOddsByMatch(lines: OddsLine[]): OddsMatchRow[] {
  if (!lines.length) return [];

  const groups = new Map<string, OddsLine[]>();
  for (const line of lines) {
    const key =
      (line.event_id || "").trim() ||
      slugPart(line.match) ||
      "evt";
    const list = groups.get(key);
    if (list) list.push(line);
    else groups.set(key, [line]);
  }

  const rows: OddsMatchRow[] = [];
  for (const [eventId, groupLines] of groups) {
    const sortedLines = [...groupLines].sort((a, b) => {
      const m = a.market.localeCompare(b.market);
      if (m !== 0) return m;
      return a.decimal_odds - b.decimal_odds;
    });
    const primary =
      groupLines.find((l) => PRIMARY_MARKET_RE.test(l.market || "")) ??
      groupLines[0];
    const markets = new Set(sortedLines.map((l) => l.market));
    rows.push({
      event_id: eventId,
      match: primary.match,
      home: primary.home,
      away: primary.away,
      sport: primary.sport,
      league: primary.league,
      kickoff: primary.kickoff,
      kickoff_iso: primary.kickoff_iso,
      primary,
      lines: sortedLines,
      marketCount: markets.size,
      lineCount: sortedLines.length,
    });
  }

  rows.sort((a, b) => {
    const am = parseKickoffMs(a.primary) ?? 0;
    const bm = parseKickoffMs(b.primary) ?? 0;
    if (am !== bm) return am - bm;
    return a.match.localeCompare(b.match);
  });
  return rows;
}

/** trim, lower, collapse spaces, en-dash/hyphen → vs */
export function matchKey(s: string): string {
  return (s || "")
    .trim()
    .toLowerCase()
    .replace(/[–—−-]/g, " vs ")
    .replace(/\s+/g, " ")
    .replace(/(?:\s*vs\s*)+/g, " vs ")
    .trim();
}

/**
 * Live feed: considered PLACE_THESE matches first, then next collection kickoffs.
 */
export function liveOddsFeedRows(
  lines: OddsLine[],
  consideredMatches: string[],
  limit = 8,
  now: Date = new Date()
): OddsMatchRow[] {
  if (limit <= 0) return [];
  const grouped = groupOddsByMatch(lines);
  const keys = new Set(consideredMatches.map(matchKey).filter(Boolean));
  const considered = grouped.filter((r) => keys.has(matchKey(r.match)));
  const rest = upcomingMatchRows(lines, Math.max(limit, grouped.length), now).filter(
    (r) => !keys.has(matchKey(r.match))
  );
  const seen = new Set<string>();
  const out: OddsMatchRow[] = [];
  for (const row of [...considered, ...rest]) {
    if (seen.has(row.event_id)) continue;
    seen.add(row.event_id);
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

/** Next kickoffs from this-run collection. Skip events >5 min in the past. */
export function upcomingMatchRows(
  lines: OddsLine[],
  limit = 6,
  now: Date = new Date()
): OddsMatchRow[] {
  const cutoff = now.getTime() - 5 * 60 * 1000;
  return groupOddsByMatch(lines)
    .filter((row) => {
      const ms = parseOddsKickoffMs({
        kickoff: row.kickoff || row.primary.kickoff,
        kickoff_iso: row.kickoff_iso || row.primary.kickoff_iso,
      });
      return ms != null && ms >= cutoff;
    })
    .slice(0, Math.max(0, limit));
}

/** Markdown note for research shortlist / agent handoff */
export function researchHandoffNote(line: OddsLine): string {
  return [
    `# Research shortlist item`,
    ``,
    `- **Match:** ${line.match}`,
    `- **Selection:** ${line.selection_label}`,
    `- **Odds:** ${line.decimal_odds.toFixed(2)}`,
    `- **Implied:** ${(line.implied_prob * 100).toFixed(1)}%`,
    `- **Sport:** ${line.sport}`,
    `- **League:** ${line.league}`,
    `- **Kick-off:** ${line.kickoff_iso || line.kickoff}`,
    `- **Event id:** ${line.event_id}`,
    ``,
    `Added from LuminaNT Odds workspace. Write evidence pack + honest p_model before recommend.`,
  ].join("\n");
}

export const DEMO_ODDS_STRUCTURED: OddsEvent[] = [
  {
    idfoevent: "demo-1",
    event: "Viking - Sandefjord",
    sport: "Football",
    competition: "Norge - Eliteserien",
    kickoff: "2026-08-14 18:00",
    kickoff_iso: "2026-08-14T18:00:00+02:00",
    home: "Viking",
    away: "Sandefjord",
    markets: [
      {
        market: "Vinner",
        outcomes: [
          { outcome: "Viking", odds: 1.28 },
          { outcome: "Uavgjort", odds: 5.7 },
          { outcome: "Sandefjord", odds: 8.8 },
        ],
      },
      {
        market: "Handikap 3-veis 0:1",
        outcomes: [
          { outcome: "Viking -1", odds: 1.75 },
          { outcome: "Uavgjort -1", odds: 3.9 },
          { outcome: "Sandefjord +1", odds: 3.55 },
        ],
      },
      {
        market: "Totalt antall mål - Over/Under 2.5",
        outcomes: [
          { outcome: "Over 2.5", odds: 1.37 },
          { outcome: "Under 2.5", odds: 2.95 },
        ],
      },
    ],
  },
  {
    idfoevent: "demo-2",
    event: "Rock, Josh - Woodhouse, Luke",
    sport: "Darts",
    competition: "World Matchplay - International",
    kickoff: "2026-08-14 19:30",
    kickoff_iso: "2026-08-14T19:30:00+02:00",
    home: "Rock, Josh",
    away: "Woodhouse, Luke",
    markets: [
      {
        market: "Vinner",
        outcomes: [
          { outcome: "Rock, Josh", odds: 1.7 },
          { outcome: "Woodhouse, Luke", odds: 2.05 },
        ],
      },
    ],
  },
  {
    idfoevent: "demo-3",
    event: "AIK - GAIS",
    sport: "Football",
    competition: "Sverige - Allsvenskan",
    kickoff: "2026-08-14 18:30",
    kickoff_iso: "2026-08-14T18:30:00+02:00",
    home: "AIK",
    away: "GAIS",
    markets: [
      {
        market: "Totalt antall mål - over/under 2.5",
        outcomes: [
          { outcome: "Over 2.5", odds: 1.75 },
          { outcome: "Under 2.5", odds: 1.95 },
        ],
      },
    ],
  },
  {
    idfoevent: "demo-4",
    event: "KF Malisheva - Vllaznia",
    sport: "Football",
    competition: "UEFA Europa Conference League",
    kickoff: "2026-08-14 20:00",
    kickoff_iso: "2026-08-14T20:00:00+02:00",
    home: "KF Malisheva",
    away: "Vllaznia",
    markets: [
      {
        market: "Vinner",
        outcomes: [
          { outcome: "KF Malisheva", odds: 1.7 },
          { outcome: "Uavgjort", odds: 3.6 },
          { outcome: "Vllaznia", odds: 4.4 },
        ],
      },
    ],
  },
  {
    idfoevent: "demo-5",
    event: "Real Madrid - Bayern Munich",
    sport: "Football",
    competition: "Champions League",
    kickoff: "2026-08-14 21:00",
    kickoff_iso: "2026-08-14T21:00:00+02:00",
    home: "Real Madrid",
    away: "Bayern Munich",
    markets: [
      {
        market: "Vinner",
        outcomes: [
          { outcome: "Real Madrid", odds: 1.75 },
          { outcome: "Uavgjort", odds: 3.8 },
          { outcome: "Bayern Munich", odds: 4.2 },
        ],
      },
    ],
  },
  {
    idfoevent: "demo-6",
    event: "Sinner - Alcaraz",
    sport: "Tennis",
    competition: "ATP",
    kickoff: "2026-08-14 22:00",
    kickoff_iso: "2026-08-14T22:00:00+02:00",
    home: "Sinner",
    away: "Alcaraz",
    markets: [
      {
        market: "Vinner",
        outcomes: [
          { outcome: "Sinner", odds: 1.58 },
          { outcome: "Alcaraz", odds: 2.38 },
        ],
      },
    ],
  },
];
