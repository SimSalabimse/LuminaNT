/**
 * Parse outbox/board_coverage_*.json (preferred) or .md (fallback).
 * Display only — never invent n_events / seats / family counts.
 */

export type BoardCoverageSeat = {
  id: string;
  role: string;
  n_events?: number;
  events?: string[];
  sports?: string[];
  must?: string;
};

export type BoardCoverage = {
  n_events: number | null;
  n_research_seats: number | null;
  rich_board: boolean | null;
  family_counts: Record<string, number>;
  sport_counts: Record<string, number>;
  seats: BoardCoverageSeat[];
  has_football?: boolean | null;
  has_specialty?: boolean | null;
  n_markets_total?: number | null;
  n_mid_band_outcomes?: number | null;
  /** Absolute or relative path to artifact when known */
  path?: string | null;
  source: "json" | "md" | "none";
};

export function emptyBoardCoverage(path?: string | null): BoardCoverage {
  return {
    n_events: null,
    n_research_seats: null,
    rich_board: null,
    family_counts: {},
    sport_counts: {},
    seats: [],
    path: path ?? null,
    source: "none",
  };
}

function asInt(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) {
    return Math.trunc(Number(v));
  }
  return null;
}

function asBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true" || s === "yes") return true;
    if (s === "false" || s === "no") return false;
  }
  return null;
}

function asCountMap(v: unknown): Record<string, number> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const n = asInt(raw);
    if (n != null) out[k] = n;
  }
  return out;
}

function parseSeats(raw: unknown): BoardCoverageSeat[] {
  if (!Array.isArray(raw)) return [];
  const out: BoardCoverageSeat[] = [];
  for (const s of raw) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    const id = String(o.id ?? o.seat ?? "").trim();
    const role = String(o.role ?? "").trim();
    if (!id && !role) continue;
    out.push({
      id: id || "?",
      role: role || "—",
      n_events: asInt(o.n_events) ?? undefined,
      events: Array.isArray(o.events)
        ? o.events.map((e) => String(e))
        : undefined,
      sports: Array.isArray(o.sports)
        ? o.sports.map((e) => String(e))
        : undefined,
      must: o.must != null ? String(o.must) : undefined,
    });
  }
  return out;
}

/** Parse board_coverage JSON artifact body. */
export function parseBoardCoverageJson(
  text: string,
  path?: string | null
): BoardCoverage {
  if (!text?.trim()) return emptyBoardCoverage(path);
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    if (!obj || typeof obj !== "object") return emptyBoardCoverage(path);
    let seats = parseSeats(obj.seat_plan);
    if (!seats.length) seats = parseSeats(obj.seats);
    if (!seats.length) seats = parseSeats(obj.research_seats);
    return {
      n_events: asInt(obj.n_events),
      n_research_seats:
        asInt(obj.n_research_seats) ?? asInt(obj.n_seats) ?? null,
      rich_board: asBool(obj.rich_board),
      family_counts: asCountMap(
        obj.family_counts ?? obj.mid_band_families ?? obj.families
      ),
      sport_counts: asCountMap(obj.sport_counts ?? obj.sports_counts),
      seats,
      has_football: asBool(obj.has_football),
      has_specialty: asBool(obj.has_specialty),
      n_markets_total: asInt(obj.n_markets_total),
      n_mid_band_outcomes: asInt(obj.n_mid_band_outcomes),
      path: path ?? null,
      source: "json",
    };
  } catch {
    return emptyBoardCoverage(path);
  }
}

/**
 * Best-effort parse of board_coverage markdown (Stage 1b template).
 * Only extracts fields present as bullet lines — never invents.
 */
export function parseBoardCoverageMd(
  text: string,
  path?: string | null
): BoardCoverage {
  if (!text?.trim()) return emptyBoardCoverage(path);
  const cov = emptyBoardCoverage(path);
  cov.source = "md";

  const nEvents = text.match(/\*\*n_events:\*\*\s*(\d+)/i);
  if (nEvents) cov.n_events = Number(nEvents[1]);

  const nSeats = text.match(
    /\*\*n_research_seats(?:\s*\(N\))?:\*\*\s*(\d+)/i
  );
  if (nSeats) cov.n_research_seats = Number(nSeats[1]);

  const rich = text.match(/\*\*rich_board:\*\*\s*(True|False|yes|no|true|false)/i);
  if (rich) cov.rich_board = /true|yes/i.test(rich[1]);

  const fb = text.match(/\*\*has_football:\*\*\s*(True|False|yes|no|true|false)/i);
  if (fb) cov.has_football = /true|yes/i.test(fb[1]);

  const sp = text.match(
    /\*\*has_specialty:\*\*\s*(True|False|yes|no|true|false)/i
  );
  if (sp) cov.has_specialty = /true|yes/i.test(sp[1]);

  const markets = text.match(/\*\*n_markets_total:\*\*\s*(\d+)/i);
  if (markets) cov.n_markets_total = Number(markets[1]);

  const mid = text.match(/\*\*n_mid_band_outcomes:\*\*\s*(\d+)/i);
  if (mid) cov.n_mid_band_outcomes = Number(mid[1]);

  // mid-band families: {'TOTALS': 59, ...} or sports dict
  const famBlock = text.match(
    /\*\*mid-band families:\*\*\s*(\{[^}]+\})/i
  );
  if (famBlock) {
    try {
      const fixed = famBlock[1]
        .replace(/'/g, '"')
        .replace(/(\w+):/g, '"$1":');
      cov.family_counts = asCountMap(JSON.parse(fixed));
    } catch {
      /* ignore */
    }
  }

  // Seat plan lines: - **Seat A** `structure_balance` — 7 events
  const seatRe =
    /\*\*Seat\s+([A-Z0-9]+)\*\*\s+`([^`]+)`\s*[—–-]\s*(\d+)\s*events?/gi;
  let m: RegExpExecArray | null;
  while ((m = seatRe.exec(text)) !== null) {
    cov.seats.push({
      id: m[1],
      role: m[2],
      n_events: Number(m[3]),
    });
  }

  return cov;
}

export type OutboxFileLike = {
  name: string;
  path: string;
  modified?: string | null;
  size?: number;
  is_dir?: boolean;
};

/**
 * Pick latest board_coverage artifact from outbox listing.
 * Prefer .json over .md when same stamp; else newest modified/name.
 */
export function pickLatestBoardCoverageFile(
  outbox: OutboxFileLike[] | null | undefined
): OutboxFileLike | null {
  if (!outbox?.length) return null;
  const hits = outbox.filter((f) => {
    if (f.is_dir) return false;
    const n = (f.name || "").toLowerCase();
    return (
      n.startsWith("board_coverage_") &&
      (n.endsWith(".json") || n.endsWith(".md"))
    );
  });
  if (!hits.length) return null;

  // Sort by modified desc, then name desc
  hits.sort((a, b) => {
    const ma = a.modified || "";
    const mb = b.modified || "";
    if (ma !== mb) return mb.localeCompare(ma);
    return (b.name || "").localeCompare(a.name || "");
  });

  // Prefer JSON sibling of same stem when available
  const top = hits[0];
  const stem = top.name.replace(/\.(json|md)$/i, "");
  const jsonSibling = hits.find(
    (h) =>
      h.name.toLowerCase() === `${stem.toLowerCase()}.json` ||
      (h.name.toLowerCase().startsWith(stem.toLowerCase()) &&
        h.name.toLowerCase().endsWith(".json"))
  );
  if (top.name.toLowerCase().endsWith(".md") && jsonSibling) {
    return jsonSibling;
  }
  // Among same modified batch, prefer json
  const sameStamp = hits.filter((h) => {
    const s = h.name.replace(/\.(json|md)$/i, "");
    return s === stem || h.modified === top.modified;
  });
  const json = sameStamp.find((h) => h.name.toLowerCase().endsWith(".json"));
  return json || top;
}

export function parseBoardCoverageText(
  text: string,
  path?: string | null
): BoardCoverage {
  const p = (path || "").toLowerCase();
  if (p.endsWith(".json") || text.trimStart().startsWith("{")) {
    const j = parseBoardCoverageJson(text, path);
    if (j.source === "json" && (j.n_events != null || j.n_research_seats != null)) {
      return j;
    }
    if (p.endsWith(".json")) return j;
  }
  return parseBoardCoverageMd(text, path);
}

/** Top family keys by count for compact UI. */
export function topFamilyEntries(
  counts: Record<string, number>,
  limit = 8
): Array<[string, number]> {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}
