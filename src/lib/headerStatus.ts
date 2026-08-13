export function formatHeaderPl(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const v = Number(n);
  const abs = Math.abs(v).toFixed(2);
  if (v > 0.005) return `+${abs}`;
  if (v < -0.005) return `-${abs}`;
  return abs;
}

export function fileDoneLabel(complete: boolean | null | undefined): string {
  if (complete === true) return "done";
  if (complete === false) return "open";
  return "—";
}

/** One-line Now-row note from snapshot.meta.reasons only. */
export function formatSnapshotReasons(
  reasons: readonly string[] | null | undefined
): string | null {
  if (!reasons?.length) return null;
  const parts = reasons.map((r) => String(r).trim()).filter(Boolean);
  if (!parts.length) return null;
  return parts.join(" · ");
}
