/**
 * Decision-quality aggregates: family / sport / explore from settled tickets.
 *
 * Family key priority (parse-on-read):
 *  1. notes `cat=` when present and non-empty
 *  2. stable map from market_family / inferMarketFamily
 *  3. Other
 *
 * Display + drill only — no bankroll mutation.
 */

import type { Bet } from "@/types";
import { inferMarketFamily } from "@/lib/markets";
import { parseCat, parseExplore, type ExploreToken } from "@/lib/notesTokens";
import { isAbandoned, isLoss, isSettled, isWin } from "@/lib/utils";

export type FamilyDimension = "family" | "sport" | "explore";

export type ExploreBucket = ExploreToken | "familiar" | "thin";

export type FamilyPerformanceRow = {
  key: string;
  n: number;
  wins: number;
  losses: number;
  stake: number;
  pl: number;
  wr: number;
  roi: number;
  /** e.g. "derived" when explore=thin inferred from family n < 3 */
  tag?: string;
  betIds: string[];
};

/**
 * Map inferred MarketFamily / raw market labels → stable display family.
 * Documented map (design §4): HUB, TOTALS, CS, pass-through codes, else Other.
 */
export function mapToDisplayFamily(raw: string | null | undefined): string {
  const f = (raw || "").trim();
  if (!f) return "Other";

  // Already a skills-style code (cat= tokens often ALL_CAPS / snake)
  if (/^[A-Z][A-Z0-9_]{0,31}$/.test(f) && f !== "OTHER") {
    // Normalize a few aliases
    if (f === "CS" || f === "CLEAN_SHEET") return "CS";
    if (f === "HUB" || f === "ML" || f === "MATCH_RESULT") return "HUB";
    if (f === "TOTALS" || f === "OU" || f === "O_U") return "TOTALS";
    return f;
  }

  const lower = f.toLowerCase();

  if (
    f === "Match result" ||
    lower === "hub" ||
    lower === "vinner" ||
    lower === "match result" ||
    lower === "match result / ml"
  ) {
    return "HUB";
  }

  if (
    f === "Clean sheet" ||
    lower === "cs" ||
    lower === "clean sheet" ||
    lower.includes("clean-sheet")
  ) {
    return "CS";
  }

  if (
    f === "Totals" ||
    f === "Totals Over" ||
    f === "Totals Under" ||
    lower.startsWith("totals") ||
    lower.includes("over/under") ||
    lower.includes("o/u")
  ) {
    return "TOTALS";
  }

  if (f === "BTTS" || lower === "btts" || lower.includes("both teams")) {
    return "BTTS";
  }

  if (f === "DNB" || lower === "dnb" || lower.includes("draw no bet")) {
    return "DNB";
  }

  if (f === "Handicap" || lower === "handicap" || lower === "handikap") {
    return "Handicap";
  }

  if (f === "Set handicap" || lower.includes("set handicap")) {
    return "Set handicap";
  }

  if (f === "Map handicap" || lower.includes("map handicap")) {
    return "Map handicap";
  }

  if (
    f === "Map totals" ||
    f === "Map totals Over" ||
    f === "Map totals Under" ||
    lower.startsWith("map totals")
  ) {
    return "Map totals";
  }

  if (f === "Player props" || lower.includes("player prop")) {
    return "Player props";
  }

  if (f === "Correct score" || lower.includes("correct score")) {
    return "Correct score";
  }

  // Skills / infer codes for set props, games, team totals, corners
  if (
    f === "ExactSets" ||
    lower === "exactsets" ||
    lower === "exact_sets" ||
    lower.includes("exact sets") ||
    lower.includes("eksakt antall sett")
  ) {
    return "ExactSets";
  }

  if (
    f === "GamesTotal" ||
    lower === "gamestotal" ||
    lower === "games_total" ||
    lower.includes("games total")
  ) {
    return "GamesTotal";
  }

  if (f === "Team totals" || lower === "team_totals" || lower === "team totals") {
    return "TEAM_TOTALS";
  }

  if (f === "Corners" || lower === "corners" || lower.includes("hjørne")) {
    return "CORNERS";
  }

  if (f === "Place / outright" || lower.includes("outright")) {
    return "Place / outright";
  }

  if (f === "Motorsport" || lower === "motorsport" || lower === "f1") {
    return "Motorsport";
  }

  if (f === "Combo" || lower === "combo") {
    return "Combo";
  }

  if (f === "Other" || lower === "other" || f === "(empty)") {
    return "Other";
  }

  // Unknown non-empty label — keep as display key (do not invent collapse)
  return f;
}

/**
 * Resolve family key for one bet (priority: cat= → market_family/infer → Other).
 */
export function resolveFamilyKey(b: Bet): string {
  const fromCat = parseCat(b.notes);
  if (fromCat) {
    // cat= is authoritative; map aliases (CS, HUB, TOTALS) but keep novel codes
    return mapToDisplayFamily(fromCat);
  }

  const fam =
    (b.market_family && String(b.market_family).trim() && b.market_family !== "Other"
      ? b.market_family
      : null) ||
    inferMarketFamily(b.selection || "", b.market_type || "");
  return mapToDisplayFamily(fam);
}

/**
 * Explicit explore token only (no derived thin).
 */
export function resolveExploreExplicit(
  b: Bet
): ExploreToken | null {
  return parseExplore(b.notes);
}

/**
 * Explore bucket for a bet given family settled counts in the current scope.
 * - notes explore=zero|thin
 * - else if family n < 3 → thin (tag derived)
 * - else familiar
 */
export function resolveExploreBucket(
  b: Bet,
  familySettledN: Map<string, number>
): { bucket: ExploreBucket; derived: boolean } {
  const explicit = parseExplore(b.notes);
  if (explicit === "zero") return { bucket: "zero", derived: false };
  if (explicit === "thin") return { bucket: "thin", derived: false };

  const fam = resolveFamilyKey(b);
  const n = familySettledN.get(fam) ?? 0;
  if (n < 3) return { bucket: "thin", derived: true };
  return { bucket: "familiar", derived: false };
}

export type AggregateOpts = {
  /** Default false — Abandoned out of performance KPIs */
  includeAbandoned?: boolean;
  dimension?: FamilyDimension;
};

function emptyRow(key: string): FamilyPerformanceRow {
  return {
    key,
    n: 0,
    wins: 0,
    losses: 0,
    stake: 0,
    pl: 0,
    wr: 0,
    roi: 0,
    betIds: [],
  };
}

function finalize(row: FamilyPerformanceRow): FamilyPerformanceRow {
  const wl = row.wins + row.losses;
  return {
    ...row,
    stake: Math.round(row.stake * 100) / 100,
    pl: Math.round(row.pl * 100) / 100,
    wr: wl > 0 ? row.wins / wl : 0,
    roi: row.stake > 0 ? row.pl / row.stake : 0,
  };
}

/**
 * Aggregate scoped bets by family | sport | explore.
 * Defaults to settled sample only (excludes Abandoned / open risk).
 */
export function aggregateFamilyPerformance(
  bets: Bet[],
  dimension: FamilyDimension = "family",
  opts?: AggregateOpts
): FamilyPerformanceRow[] {
  const includeAbandoned = opts?.includeAbandoned === true;

  const sample = bets.filter((b) => {
    if (includeAbandoned) {
      return isSettled(b.result) || isAbandoned(b.result);
    }
    return isSettled(b.result);
  });

  // Family n for explore derived thin (settled only, same exclusion policy)
  const familyN = new Map<string, number>();
  for (const b of sample) {
    if (!isSettled(b.result) && !includeAbandoned) continue;
    if (!isSettled(b.result)) continue;
    const k = resolveFamilyKey(b);
    familyN.set(k, (familyN.get(k) || 0) + 1);
  }

  const map = new Map<string, FamilyPerformanceRow>();
  const derivedKeys = new Set<string>();

  for (const b of sample) {
    let key: string;
    let derived = false;

    if (dimension === "family") {
      key = resolveFamilyKey(b);
    } else if (dimension === "sport") {
      key = (b.sport || "").trim() || "(empty)";
    } else {
      const ex = resolveExploreBucket(b, familyN);
      key = ex.bucket;
      derived = ex.derived;
      if (derived) derivedKeys.add(key);
    }

    const row = map.get(key) || emptyRow(key);
    row.n += 1;
    if (isWin(b.result)) row.wins += 1;
    if (isLoss(b.result)) row.losses += 1;
    row.stake += Number(b.stake_nok) || 0;
    row.pl += Number(b.p_l_nok) || 0;
    if (b.bet_id) row.betIds.push(String(b.bet_id));
    if (derived) row.tag = "derived";
    map.set(key, row);
  }

  // If any thin tickets were derived, tag the thin row
  if (dimension === "explore" && derivedKeys.has("thin")) {
    const thin = map.get("thin");
    if (thin && !thin.tag) thin.tag = "derived";
  }

  return Array.from(map.values())
    .map(finalize)
    .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}

/** Summary KPIs over an aggregate table (already Abandoned-excluded). */
export function familyPerformanceSummary(rows: FamilyPerformanceRow[]): {
  n: number;
  wins: number;
  losses: number;
  stake: number;
  pl: number;
  wr: number;
  roi: number;
} {
  let n = 0;
  let wins = 0;
  let losses = 0;
  let stake = 0;
  let pl = 0;
  for (const r of rows) {
    n += r.n;
    wins += r.wins;
    losses += r.losses;
    stake += r.stake;
    pl += r.pl;
  }
  const wl = wins + losses;
  return {
    n,
    wins,
    losses,
    stake: Math.round(stake * 100) / 100,
    pl: Math.round(pl * 100) / 100,
    wr: wl > 0 ? wins / wl : 0,
    roi: stake > 0 ? pl / stake : 0,
  };
}

/**
 * Canonical market-family options for Ledger filter chips.
 * Groups raw NT market_type string duplicates under display family keys.
 */
export function canonicalMarketFilterOptions(bets: Bet[]): string[] {
  const keys = new Set<string>();
  for (const b of bets) {
    const rawBlank = !(b.market_type || "").trim();
    if (rawBlank && !(b.market_family || "").trim() && !parseCat(b.notes)) {
      keys.add("(empty)");
      continue;
    }
    keys.add(resolveFamilyKey(b));
  }
  return Array.from(keys).sort((a, b) => {
    if (a === "(empty)") return 1;
    if (b === "(empty)") return -1;
    return a.localeCompare(b);
  });
}
