export function formatSlipEvPct(ev: number | null | undefined): string {
  if (ev == null || !Number.isFinite(Number(ev))) return "—";
  const pct = Number(ev) * 100;
  const body = Math.abs(pct).toFixed(1) + "%";
  if (pct > 0.05) return `+${body}`;
  if (pct < -0.05) return `-${body}`;
  return body;
}
