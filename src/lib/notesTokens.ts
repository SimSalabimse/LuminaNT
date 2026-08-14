/**
 * Parse-on-read tokens from classic bet notes (skills / desk-run).
 * Prefer these over inventing schema fields on the bridge export.
 *
 * Common shapes: cat=HUB, explore=zero|thin, structure=, EV=, p_model=
 */

/**
 * Parse `EV=0.04` or `EV=+4%`. Absolute value > 1 is treated as percent (/100).
 * Null when the token is missing or not numeric.
 */
export function parseEvFromNotes(
  notes: string | null | undefined
): number | null {
  const s = notes || "";
  if (!s) return null;
  const m = s.match(/\bEV\s*=\s*([+-]?\d+(?:\.\d+)?)\s*%?/i);
  if (!m) return null;
  let n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  if (Math.abs(n) > 1) n = n / 100;
  return n;
}

/**
 * Research `sources=` pipe or comma URLs. Does not read `result_sources=`.
 * Empty when the token is absent or has no http(s) URLs.
 */
export function parseSources(notes: string | null | undefined): string[] {
  const s = notes || "";
  if (!s) return [];
  const m = s.match(/\bsources\s*=\s*([^\n\r]+)/i);
  if (!m) return [];
  let raw = m[1].trim();
  const semi = raw.indexOf(";");
  if (semi >= 0) raw = raw.slice(0, semi).trim();
  if (!raw || raw === "-" || raw === "—") return [];
  return raw
    .split(/[|,]/)
    .map((u) => u.trim().replace(/[)>\]`]+$/g, ""))
    .filter((u) => u.length > 0 && /^https?:\/\//i.test(u));
}

/** Category / market-family token from notes (`cat=HUB`, `cat=TOTALS`, …). */
export function parseCat(notes: string | null | undefined): string | null {
  const s = (notes || "").trim();
  if (!s) return null;
  // cat=TOKEN — stop at whitespace, semicolon, pipe, comma
  const m = s.match(/\bcat\s*=\s*([^\s;|,]+)/i);
  if (!m) return null;
  const v = m[1].trim();
  if (!v || v === "-" || v === "—") return null;
  return v;
}

export type ExploreToken = "zero" | "thin";

/**
 * Explicit explore token from notes (`explore=zero` / `explore=thin`).
 * Bare EXPLORE flag without a value is not a bucket (returns null).
 */
export function parseExplore(
  notes: string | null | undefined
): ExploreToken | null {
  const s = (notes || "").trim();
  if (!s) return null;
  const m = s.match(/\bexplore\s*=\s*([^\s;|,]+)/i);
  if (!m) return null;
  const v = m[1].trim().toLowerCase();
  if (v === "zero") return "zero";
  if (v === "thin") return "thin";
  return null;
}

/** True when notes mark the ticket as explore (token or bare EXPLORE word). */
export function hasExploreFlag(notes: string | null | undefined): boolean {
  if (parseExplore(notes)) return true;
  return /\bEXPLORE\b/i.test(notes || "");
}

/**
 * Post-settle learn classification (desk-run Stage 0c).
 * Exactly one of: process_miss | unforeseeable | mixed | monitor.
 */
export type LearnToken =
  | "process_miss"
  | "unforeseeable"
  | "mixed"
  | "monitor";

const LEARN_VALUES = new Set<string>([
  "process_miss",
  "unforeseeable",
  "mixed",
  "monitor",
]);

/**
 * Parse `learn=` from notes, freeform table cells, or settle-learn markdown.
 * Accepts `learn=process_miss`, backtick-wrapped values, and table cells
 * like `| **learn=** | \`unforeseeable\` |`.
 */
export function parseLearn(
  text: string | null | undefined
): LearnToken | null {
  const s = (text || "").trim();
  if (!s) return null;
  // learn=token or learn=`token`
  const m = s.match(
    /\blearn\s*=\s*`?(process_miss|unforeseeable|mixed|monitor)`?/i
  );
  if (m) {
    const v = m[1].toLowerCase();
    if (LEARN_VALUES.has(v)) return v as LearnToken;
  }
  // Markdown table: **learn=** | `unforeseeable`  (token not glued to =)
  const m2 = s.match(
    /\blearn\s*=\s*(?:\*\*)?\s*[|:\s]+`?(process_miss|unforeseeable|mixed|monitor)`?/i
  );
  if (m2) {
    const v = m2[1].toLowerCase();
    if (LEARN_VALUES.has(v)) return v as LearnToken;
  }
  return null;
}

/**
 * Parse `result_sources=` pipe-separated URLs (settlement verification).
 * Returns null when token absent; empty array only if token present with no URLs.
 */
export function parseResultSources(
  text: string | null | undefined
): string[] | null {
  const s = text || "";
  if (!s) return null;
  const m = s.match(/\bresult_sources\s*=\s*([^\n\r]+)/i);
  if (!m) return null;
  // Stop value at semicolon (notes token separator) or trailing table junk
  let raw = m[1].trim();
  const semi = raw.indexOf(";");
  if (semi >= 0) raw = raw.slice(0, semi).trim();
  if (!raw || raw === "-" || raw === "—") return [];
  return raw
    .split("|")
    .map((u) => u.trim().replace(/[)>\]`]+$/g, ""))
    .filter((u) => u.length > 0 && /^https?:\/\//i.test(u));
}

/**
 * Parse `NO_WEB_RESULT=` reason token (timeout|no_results|offline|user_skip|…).
 */
export function parseNoWebResult(
  text: string | null | undefined
): string | null {
  const s = (text || "").trim();
  if (!s) return null;
  const m = s.match(/\bNO_WEB_RESULT\s*=\s*([^\s;|,`]+)/i);
  if (!m) return null;
  const v = m[1].trim();
  if (!v || v === "-" || v === "—") return null;
  return v;
}

/** Edge gate mirror of `nt_bridge.learning_tags.may_update_edges` (display only). */
export function mayUpdateEdgesFromLearn(learn: LearnToken | null): boolean {
  return learn === "process_miss" || learn === "mixed";
}
