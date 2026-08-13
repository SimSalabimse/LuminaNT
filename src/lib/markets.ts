/**
 * Canonical market families — mirrors nt-betting-tracker `infer_market`.
 * Always prefer selection text so empty/raw market_type does not create junk buckets.
 * Totals are split Over/Under when the side is clear.
 */

export type MarketFamily =
  | "BTTS"
  | "DNB"
  | "Handicap"
  | "Set handicap"
  | "Map handicap"
  | "Map totals"
  | "Map totals Over"
  | "Map totals Under"
  | "Player props"
  | "Clean sheet"
  | "Correct score"
  | "ExactSets"
  | "GamesTotal"
  | "Team totals"
  | "Corners"
  | "Place / outright"
  | "Motorsport"
  | "Totals"
  | "Totals Over"
  | "Totals Under"
  | "Match result"
  | "Combo"
  | "Other";

function totalsSide(selection: string): "Over" | "Under" | null {
  const sel = (selection || "").toLowerCase();
  if (
    /(?<![/\w])under\s*[\d,.]/.test(sel) ||
    /(?<![/\w])under\s+(?:\d|mål|goals?|games?|points?|corners?)/.test(sel)
  ) {
    return "Under";
  }
  if (
    /(?<![/\w])over\s*[\d,.]/.test(sel) ||
    /(?<![/\w])over\s+(?:\d|mål|goals?|games?|points?|corners?)/.test(sel)
  ) {
    return "Over";
  }
  if (/:\s*under\b/.test(sel)) return "Under";
  if (/:\s*over\b/.test(sel)) return "Over";
  const hasUnder = /(?<![/\w])under\b/.test(sel);
  const hasOver = /(?<![/\w])over\b/.test(sel);
  if (hasUnder && !hasOver) return "Under";
  if (hasOver && !hasUnder) return "Over";
  return null;
}

export function inferMarketFamily(selection: string, marketType = ""): MarketFamily {
  const sel = (selection || "").trim();
  const selL = sel.toLowerCase();
  const s = `${selL} ${(marketType || "").toLowerCase()}`.trim();

  if (s.includes("begge lag") || s.includes("btts") || s.includes("both teams")) {
    return "BTTS";
  }
  if (s.includes("holder nullen") || s.includes("clean sheet") || s.includes("clean-sheet")) {
    return "Clean sheet";
  }
  if (
    s.includes("correct score") ||
    s.includes("riktig resultat") ||
    s.includes("korrekt resultat")
  ) {
    return "Correct score";
  }
  if (s.includes("tilbakebetales") || s.includes("dnb") || s.includes("draw no bet")) {
    return "DNB";
  }

  if (s.includes("kart") || /\bmaps?\b/.test(s)) {
    if (s.includes("total") || s.includes("over") || s.includes("under") || s.includes("totalt")) {
      const side = totalsSide(sel);
      if (side === "Over") return "Map totals Over";
      if (side === "Under") return "Map totals Under";
      return "Map totals";
    }
    return "Map handicap";
  }

  // Tennis exact set count (skills cat=ExactSets) — before set HC / totals
  if (
    /eksakt\s+antall\s+sett/.test(selL) ||
    /exact\s+(?:number\s+of\s+)?sets?/.test(selL) ||
    /exact.?sets?/.test(selL) ||
    /best\s+av\s+3/.test(selL) && /sett/.test(selL) && /:\s*[23]\s*$/.test(selL)
  ) {
    return "ExactSets";
  }

  if (
    /[+-]\s?\d+(?:[.,]\d+)?\s*sets?\b/.test(selL) ||
    (selL.includes("sets") && /[+-]\s?\d/.test(selL))
  ) {
    return "Set handicap";
  }

  // Games O/U (tennis) — before generic totals (totalt antall games)
  if (
    /totalt\s+antall\s+games/.test(selL) ||
    /games?\s+(?:over|under|o\/u)/.test(selL) ||
    /(?:over|under)\s+\d+(?:[.,]\d+)?\s*games?/.test(selL) ||
    (/\bgames?\b/.test(selL) &&
      (selL.includes("over") || selL.includes("under") || selL.includes("totalt")))
  ) {
    return "GamesTotal";
  }

  // Team totals (e.g. "Athletics totalt 3.5", "Bristol City Totalt 1.5")
  if (
    (/\btotalt\s+\d/.test(selL) || /\bteam\s+total/.test(selL)) &&
    !/totalt\s+antall\s+mål/.test(selL) &&
    !/totalt\s+antall\s+games/.test(selL) &&
    !/over\/under/.test(selL)
  ) {
    return "Team totals";
  }

  // Corners
  if (/hjørne|hjorne|corner/.test(selL)) {
    return "Corners";
  }

  if (
    s.includes("handikap") ||
    s.includes("handicap") ||
    s.includes("asian") ||
    /[+-]\s?\d+(?:[.,]\d+)?(?:\s*(?:sets?|maps?|games?))?\s*$/.test(selL) ||
    /\s[+-]\s?\d+(?:[.,]\d+)?\s*(?:\(|$)/.test(selL) ||
    /^[a-zæøå0-9 .'/-]+\s+[+-]\s?\d+(?:[.,]\d+)?$/.test(selL)
  ) {
    return "Handicap";
  }

  if (
    s.includes("scorer") ||
    s.includes("to score") ||
    s.includes("målscorer") ||
    s.includes("anytime")
  ) {
    return "Player props";
  }

  if (
    /\btopp?\s*\d/.test(s) ||
    s.includes("topp ") ||
    /\btop\s*\d/.test(s) ||
    s.includes("outright") ||
    s.includes("rytter") ||
    s.includes("best leadout")
  ) {
    return "Place / outright";
  }

  if (
    s.includes("safety car") ||
    s.includes("raskeste runde") ||
    s.includes("fastest lap") ||
    s.includes("formel 1") ||
    s.includes("f1 ")
  ) {
    return "Motorsport";
  }

  const isTotals =
    s.includes("totalt") ||
    s.includes("over/under") ||
    s.includes("over under") ||
    s.includes(" o/u") ||
    /(?<![/\w])over\b/.test(s) ||
    /(?<![/\w])under\b/.test(s) ||
    (s.includes("total") &&
      (s.includes("mål") ||
        s.includes("goal") ||
        s.includes("game") ||
        s.includes("point") ||
        s.includes("corner")));

  if (isTotals) {
    const side = totalsSide(sel);
    if (side === "Over") return "Totals Over";
    if (side === "Under") return "Totals Under";
    return "Totals";
  }

  if (
    s.includes("to win") ||
    s.includes("vinner") ||
    s.includes("seier") ||
    s.includes("winner") ||
    ["uavgjort", "draw", "x", "1", "2", "1x2"].includes(selL) ||
    selL.startsWith("hub") ||
    (s.includes("uavgjort") && !s.includes("tilbakebetales")) ||
    s.includes(" win")
  ) {
    return "Match result";
  }
  if (s.includes("win")) {
    return "Match result";
  }

  if (sel && !/\d/.test(selL)) {
    if (sel.includes(",")) return "Place / outright";
    const words = selL.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 5 && !selL.includes(" vs ") && !` ${selL} `.includes(" - ")) {
      return "Match result";
    }
  }

  const mt = (marketType || "").trim();
  if (mt === "HUB") return "Match result";
  if (mt === "Combo") return "Combo";
  const known: MarketFamily[] = [
    "BTTS",
    "Totals",
    "Totals Over",
    "Totals Under",
    "Match result",
    "DNB",
    "Handicap",
    "Map totals",
    "Map totals Over",
    "Map totals Under",
    "Map handicap",
    "Set handicap",
    "Player props",
    "Clean sheet",
    "Correct score",
    "ExactSets",
    "GamesTotal",
    "Team totals",
    "Corners",
    "Place / outright",
    "Motorsport",
  ];
  if ((known as string[]).includes(mt)) return mt as MarketFamily;
  return "Other";
}

/** Short label for UI */
export function marketFamilyLabel(family: string): string {
  const map: Record<string, string> = {
    BTTS: "BTTS",
    DNB: "DNB",
    Handicap: "Handicap / spread",
    "Set handicap": "Set handicap",
    "Map handicap": "Map handicap",
    "Map totals": "Map totals",
    "Map totals Over": "Map totals Over",
    "Map totals Under": "Map totals Under",
    "Player props": "Player props",
    "Clean sheet": "Clean sheet",
    "Correct score": "Correct score",
    ExactSets: "Exact sets",
    GamesTotal: "Games total",
    "Team totals": "Team totals",
    TEAM_TOTALS: "Team totals",
    Corners: "Corners",
    CORNERS: "Corners",
    "Place / outright": "Place / outright",
    Motorsport: "Motorsport",
    Totals: "Totals (O/U)",
    "Totals Over": "Totals Over",
    "Totals Under": "Totals Under",
    "Match result": "Match result / ML",
    Combo: "Combo",
    Other: "Other",
    "(empty)": "Unspecified market",
  };
  return map[family] || family;
}

/** Pull a totals line (e.g. 2.5, 21.5) from market key or selection text. */
function extractTotalsLine(text: string): string | null {
  const s = (text || "").trim();
  if (!s) return null;
  // Prefer explicit Over/Under N.N in selection
  const sideLine = s.match(
    /(?:over|under)\s*(\d+(?:[.,]\d+)?)/i
  );
  if (sideLine) return sideLine[1].replace(",", ".");
  // Trailing number on market name: "... Over/Under 2.5"
  const trail = s.match(/(\d+(?:[.,]\d+)?)\s*$/);
  if (trail && /totalt|total|over|under|o\/u|mål|maal|goals?|games?/i.test(s)) {
    return trail[1].replace(",", ".");
  }
  return null;
}

/**
 * Label for NT totals market_type keys — keep line AND Over/Under side when known.
 * Never collapse distinct keys into a single identical "Totals (O/U)".
 *
 * Examples:
 *   "… Over/Under 2.5" + only Overs in ledger → "Totals Over 2.5"
 *   "… Over/Under 2.5" + O and U             → "Totals 2.5 (Over + Under)"
 *   "… Over/Under"     + no line on key      → "Totals (no line)" / side if pure
 */
function formatTotalsLearningLabel(
  key: string,
  bets?: Array<{ market_type?: string; selection?: string; market_family?: string }>
): string {
  const k = key.trim();
  const related = (bets || []).filter(
    (b) => (b.market_type || "").trim() === k
  );

  const lines = new Set<string>();
  const sides = new Set<"Over" | "Under">();
  const keyLine = extractTotalsLine(k);
  if (keyLine) lines.add(keyLine);

  for (const b of related) {
    const sel = b.selection || "";
    const side = totalsSide(sel);
    if (side) sides.add(side);
    const ln = extractTotalsLine(sel);
    if (ln) lines.add(ln);
  }

  // Prefer the line from the market key (distinguishes "O/U 2.5" vs plain "O/U")
  const line =
    keyLine ||
    (lines.size === 1 ? [...lines][0] : null);
  const mixedLines = !keyLine && lines.size > 1;

  // Pure Over or pure Under across ledger for this market_type
  if (sides.size === 1) {
    const side = [...sides][0];
    if (line) return `Totals ${side} ${line}`;
    if (mixedLines) return `Totals ${side} (mixed lines)`;
    return `Totals ${side}`;
  }

  // Both sides present
  if (sides.size > 1) {
    if (line) return `Totals ${line} (Over + Under)`;
    if (mixedLines) return "Totals (Over + Under, mixed lines)";
    return "Totals (Over + Under)";
  }

  // No selection sides available — still keep keys distinct via line on the name
  if (line) return `Totals O/U ${line}`;
  if (mixedLines) return "Totals O/U (mixed lines)";
  // Plain "Totalt antall mål - Over/Under" with no usable side data
  return "Totals O/U (no line)";
}

/**
 * Human label for a learning.json market key (raw market_type or "(empty)").
 * When key is blank/(empty), infer from ledger rows with empty market_type.
 */
export function learningMarketDisplayLabel(
  key: string,
  bets?: Array<{ market_type?: string; selection?: string; market_family?: string }>
): string {
  const k = (key || "").trim();
  if (k && k !== "(empty)") {
    // Already fine-grained learning keys (engine / sync_to_luminant)
    if (
      /^(BTTS|Totals|Game totals|Map totals|Handicap|Set handicap|Map handicap|Match result|Clean sheet|DNB|Player props|Correct score|ExactSets|Corners|Team totals|Place \/ outright|Motorsport|Other)\b/i.test(
        k
      )
    ) {
      if (/^ExactSets$/i.test(k)) return "Exact sets";
      return k;
    }
    // Legacy NT raw market_type strings
    if (k === "Vinner" || k === "HUB") return marketFamilyLabel("Match result");
    if (/^handikap$/i.test(k) || /^handicap$/i.test(k)) {
      return marketFamilyLabel("Handicap");
    }
    // Legacy coarse totals: resolve Over/Under + line from ledger
    if (/totalt|over\s*\/\s*under|over\/under|\bo\/u\b|totals?/i.test(k)) {
      return formatTotalsLearningLabel(k, bets);
    }
    const asFamily = marketFamilyLabel(k);
    if (asFamily !== k) return asFamily;
    return k;
  }

  const emptyBets = (bets || []).filter((b) => !(b.market_type || "").trim());
  if (emptyBets.length) {
    const families = new Set(
      emptyBets.map((b) => {
        if (b.market_family && b.market_family !== "Other") {
          return b.market_family;
        }
        return inferMarketFamily(b.selection || "", b.market_type || "");
      })
    );
    if (families.size === 1) {
      return marketFamilyLabel([...families][0]);
    }
    if (families.size > 1) {
      return [...families].map((f) => marketFamilyLabel(f)).join(" · ");
    }
  }
  return "Unspecified market";
}

/** Guess sport when column empty (common NT ledger gaps). */
export function inferSport(sport: string, match: string, selection: string): string {
  const sp = (sport || "").trim().toLowerCase();
  if (sp && sp !== "unknown" && sp !== "other") return sp;
  const blob = `${match} ${selection}`.toLowerCase();
  if (
    blob.includes("safety car") ||
    blob.includes("raskeste runde") ||
    blob.includes("fastest lap") ||
    blob.includes("formel") ||
    blob.includes("f1 ")
  ) {
    return "f1";
  }
  if (blob.includes("vinner:") || blob.includes("sett") || blob.includes("games handikap") || blob.includes("sets")) {
    return "tennis";
  }
  if (blob.includes("kart") || blob.includes("maps") || blob.includes("cs2") || blob.includes("dota")) {
    return "esports";
  }
  if (
    blob.includes("btts") ||
    blob.includes("begge lag") ||
    blob.includes("totalt antall mål") ||
    blob.includes("to win") ||
    blob.includes("uavgjort") ||
    blob.includes(" vs ")
  ) {
    return sp === "other" ? sp : "football";
  }
  return sp || "unknown";
}
