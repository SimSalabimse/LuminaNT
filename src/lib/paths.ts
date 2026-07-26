/**
 * Display-only path helpers. Never rewrite store / on-disk repo roots.
 */

/** Normalize separators and strip trailing slashes (except root). */
function normalizePathSeparators(path: string): string {
  let p = (path || "").replace(/\\/g, "/");
  // Keep Windows drive root "C:/" but strip trailing slash on longer paths
  if (p.length > 1 && p.endsWith("/")) {
    p = p.replace(/\/+$/, "");
  }
  return p;
}

/**
 * Collapse equal consecutive trailing path segments for DISPLAY only.
 * e.g. `…/nt-betting-tracker/nt-betting-tracker` → `…/nt-betting-tracker`
 * Does not rewrite store paths.
 */
export function collapseDuplicateTrailingSegment(path: string): string {
  if (!path) return path;
  const normalized = normalizePathSeparators(path);
  const segs = normalized.split("/");
  while (
    segs.length >= 2 &&
    segs[segs.length - 1] !== "" &&
    segs[segs.length - 1] === segs[segs.length - 2]
  ) {
    segs.pop();
  }

  let out = segs.join("/");
  // Preserve original separator style if input used backslashes only
  if (path.includes("\\") && !path.includes("/")) {
    out = out.replace(/\//g, "\\");
  }
  return out;
}

/**
 * Short label for TopBar etc.: last `maxSegments` after collapsing duplicate leaf.
 * e.g. `C:\Users\…\nt-betting-tracker\nt-betting-tracker` → `Sander/nt-betting-tracker`
 * (not `nt-betting-tracker/nt-betting-tracker`).
 */
export function formatRepoPathLabel(path: string, maxSegments = 2): string {
  if (!path) return "";
  const collapsed = collapseDuplicateTrailingSegment(path);
  const normalized = normalizePathSeparators(collapsed);
  const segs = normalized.split("/").filter((s) => s !== "");
  if (segs.length === 0) return normalized || path;
  const take = Math.max(1, maxSegments);
  return segs.slice(-take).join("/");
}

/**
 * Middle-truncate a path for display: keep head and tail with an ellipsis.
 * e.g. `C:\Users\Sander\Documents\GitHub\nt-betting-tracker` →
 * `C:\Users\Sander\…\nt-betting-tracker` when over maxLen.
 */
export function truncatePathMiddle(path: string, maxLen: number): string {
  if (!path) return "";
  if (maxLen <= 0) return "";
  if (path.length <= maxLen) return path;
  if (maxLen <= 1) return "…".slice(0, maxLen);

  const ellipsis = "…";
  const budget = maxLen - ellipsis.length;
  if (budget <= 0) return ellipsis.slice(0, maxLen);

  // Prefer slightly more tail so the leaf folder stays readable
  const tailLen = Math.max(1, Math.ceil(budget * 0.55));
  const headLen = Math.max(1, budget - tailLen);
  if (headLen + tailLen > budget) {
    return path.slice(0, Math.max(0, maxLen - 1)) + ellipsis;
  }
  return path.slice(0, headLen) + ellipsis + path.slice(path.length - tailLen);
}
