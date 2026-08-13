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
