/**
 * Shared presentation helpers — scrub engine/debug text and humanize badge tags.
 * Display-only: never mutate stored notes, CSV, or snapshot fields.
 */

/** Last path segment for Windows/Unix paths. */
export function pathBasename(path: string | null | undefined): string {
  const p = String(path ?? "").trim();
  if (!p) return "";
  const parts = p.split(/[/\\]/).filter(Boolean);
  return parts[parts.length - 1] || p;
}

/** True when the string looks like an absolute or multi-segment filesystem path. */
function isPathLike(s: string): boolean {
  if (/^[A-Za-z]:[\\/]/.test(s)) return true;
  if (s.startsWith("\\\\") || s.startsWith("//")) return true;
  if (s.startsWith("/") && s.includes("/", 1)) return true;
  if ((s.includes("\\") || s.includes("/")) && /[/\\]/.test(s.slice(1))) return true;
  return false;
}

/**
 * Absolute Windows path: C:\… or C:/…
 * Segments may contain spaces (Program Files, John Doe); stop at | " ' < > or newline.
 */
const WIN_ABS_PATH =
  /[A-Za-z]:(?:[\\/][^\\/|;"'<>\n\r]+)+/g;

/**
 * UNC path: \\server\share\…
 * Segments may contain spaces; same delimiter rules as WIN_ABS_PATH.
 */
const UNC_PATH =
  /\\\\(?:[^\\/|;"'<>\n\r]+\\)+[^\\/|;"'<>\n\r]+/g;

/** Absolute Unix path with ≥2 segments (no spaces — common server paths). */
const UNIX_ABS_PATH = /(?:\/[\w.+@-]+){2,}/g;

/** Replace absolute/UNC/Unix paths with basename. */
function scrubPaths(s: string): string {
  const toBase = (m: string) => pathBasename(m) || m;
  return s
    .replace(WIN_ABS_PATH, toBase)
    .replace(UNC_PATH, toBase)
    .replace(UNIX_ABS_PATH, toBase);
}

/** Pull a short message body from a traceback blob (empty if none). */
function extractTraceMessage(s: string): string {
  const err = s.match(
    /\b(?:[A-Za-z_]?[\w.]*Error|Exception)\s*:\s*([^\n\r]+)/
  );
  if (err) {
    return (err[1] || "").trim();
  }
  return "";
}

/**
 * Collapse engine/debug noise for free-form UI surfaces (logs, toasts, MD).
 * Rule table (design §1.1): paths → basename, err/Trace → short message,
 * br_v2 → "Bankroll rules v2", explore market/virgin → human labels.
 */
export function scrubDebugText(
  input: string,
  opts?: { keepPaths?: boolean }
): string {
  if (input == null) return "";
  let s = String(input);
  if (!s) return "";

  const applyPaths = (text: string) =>
    opts?.keepPaths ? text : scrubPaths(text);

  // 2) Traceback / stack frames → one-liner (then path-scrub the result)
  const hasTrace =
    /\bTraceback\b/i.test(s) ||
    /^\s*File ["'].+", line \d+/m.test(s) ||
    /\n\s+at\s+\S+/m.test(s);
  if (hasTrace) {
    const isAgent = /agent/i.test(s);
    const prefix = isAgent ? "Agent error" : "Command failed";
    const msg = extractTraceMessage(s);
    if (!msg) return prefix;
    return applyPaths(`${prefix}: ${msg}`);
  }

  // err=N → short cue (keep surrounding context when present)
  if (/\berr\s*=\s*\d+\b/i.test(s)) {
    const onlyErr = /^\s*err\s*=\s*\d+\s*$/i.test(s.trim());
    if (onlyErr) return "Command failed";
    s = s.replace(/\berr\s*=\s*\d+\b/gi, "failed");
  }

  // 5) explore market / explore virgin sport fragments
  s = s.replace(
    /\bexplore\s+market\s*:\s*([^\n;|]+)/gi,
    (_m, rest: string) => {
      const label = String(rest).trim().replace(/\s+n=\d+\s*$/i, "").trim();
      return label ? `Explore · ${label}` : "Explore";
    }
  );
  s = s.replace(
    /\bexplore\s+virgin\s+sport\s*:\s*([^\n;|]+)/gi,
    (_m, rest: string) => {
      const label = String(rest).trim().replace(/\s+n=\d+\s*$/i, "").trim();
      return label ? `Explore · ${label}` : "Explore";
    }
  );
  s = s.replace(
    /\bexplore\s+virgin\s*:\s*([^\n;|]+)/gi,
    (_m, rest: string) => {
      const label = String(rest).trim().replace(/\s+n=\d+\s*$/i, "").trim();
      return label ? `Explore · ${label}` : "Explore";
    }
  );

  // 3) br_v2 version tags
  s = s.replace(/\brules\s*=\s*br_v2[\w.-]*/gi, "Bankroll rules v2");
  s = s.replace(/\bbr_v2[\w.-]*/gi, "Bankroll rules v2");

  // 1) Paths → basename (unless keepPaths)
  s = applyPaths(s);

  // Collapse runs of whitespace after scrubbing
  s = s.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return s;
}

export type HumanizedTag = {
  label: string;
  /** Optional tooltip / advanced detail (often the raw token). */
  detail?: string;
};

/**
 * Map badge-sized engine tokens to operator labels.
 * Covers EXPLORE, p_model, thin, br_v2 (and close variants).
 */
export function humanizeTag(raw: string): HumanizedTag {
  const original = String(raw ?? "").trim();
  if (!original) return { label: "—" };

  const key = original.toLowerCase().replace(/\s+/g, " ");

  // br_v2 / rules=br_v2…
  if (/^(rules\s*=\s*)?br_v2/i.test(original) || key === "br_v2") {
    return {
      label: "Bankroll rules v2",
      detail: original,
    };
  }

  // EXPLORE (bare or with payload)
  if (/^explore\b/i.test(original) || key === "explore") {
    const colon = original.match(
      /^explore\s*(?:market|virgin(?:\s+sport)?)\s*:\s*(.+)$/i
    );
    if (colon) {
      const rest = colon[1].trim().replace(/\s+n=\d+\s*$/i, "").trim();
      return {
        label: rest ? `Explore · ${rest}` : "Explore",
        detail: original,
      };
    }
    return { label: "Explore", detail: original };
  }

  // p_model / p_model=0.55
  const pModel = original.match(/^p_model\s*=\s*([+-]?\d+(?:[.,]\d+)?)\s*$/i);
  if (pModel) {
    let v = Number(pModel[1].replace(",", "."));
    if (Number.isNaN(v)) {
      return { label: "Model p", detail: original };
    }
    if (v > 1) v /= 100;
    const pct = `${(v * 100).toFixed(v * 100 >= 10 ? 0 : 1)}%`;
    return {
      label: `Model p ${pct}`,
      detail: original,
    };
  }
  if (/^p_model$/i.test(original)) {
    return {
      label: "Model p",
      detail: "No p_model on ticket",
    };
  }

  // thin / thin sample status
  if (/^thin\b/i.test(original) || key === "thin") {
    return {
      label: "Thin sample",
      detail: original === "thin" ? "Low sample — treat with caution" : original,
    };
  }

  // Path-like tokens → basename (for accidental path chips)
  if (isPathLike(original) && /[/\\]/.test(original)) {
    return {
      label: pathBasename(original),
      detail: original,
    };
  }

  return { label: original };
}
