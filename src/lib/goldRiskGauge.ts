export const GAUGE_SIZE = 88;
export const GAUGE_STROKE = 6;
export const GAUGE_PAD = 2;
export const GAUGE_R = GAUGE_SIZE / 2 - GAUGE_STROKE / 2 - GAUGE_PAD;

export function riskShare(
  openRisk: number,
  cap: number | null | undefined
): number | null {
  if (cap == null || !Number.isFinite(cap) || cap <= 0) return null;
  return Math.min(1, Math.max(0, openRisk / cap));
}

export type ArcSpec = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  large: boolean;
  sweepDegrees: number;
  d: string;
};

/** Clockwise. share=1 → 359.999 (no path close). */
export function goldRiskGaugeArc(
  share: number,
  cx = GAUGE_SIZE / 2,
  cy = GAUGE_SIZE / 2,
  radius = GAUGE_R
): ArcSpec {
  const theta = share >= 1 ? 359.999 : share * 360;
  const startDeg = 180;
  const endDeg = startDeg + theta;
  const to = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };
  const s = to(startDeg);
  const e = to(endDeg);
  const large = theta > 180;
  const d = `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${large ? 1 : 0} 1 ${e.x} ${e.y}`;
  return {
    startX: s.x,
    startY: s.y,
    endX: e.x,
    endY: e.y,
    large,
    sweepDegrees: theta,
    d,
  };
}
