/** Home board chrome: TopBar 56 + next-action 20 + frame pad 16. */
const TOP_BAR = 56;
const NEXT_ACTION = 20;
const FRAME_PAD = 16;
const BOTTOM_WIDE = 168;
const BOTTOM_MEDIUM = 160;

export function boardHeight(
  windowH: number,
  nextActionVisible: boolean
): number {
  const next = nextActionVisible ? NEXT_ACTION : 0;
  const bottom = windowH >= 960 ? BOTTOM_WIDE : BOTTOM_MEDIUM;
  return windowH - TOP_BAR - next - FRAME_PAD - bottom;
}

export function orbRange(
  wide: boolean,
  featured: boolean
): { min: number; max: number; featuredMin: number } {
  if (wide) {
    return featured
      ? { min: 360, max: 520, featuredMin: 280 }
      : { min: 420, max: 520, featuredMin: 0 };
  }
  return featured
    ? { min: 180, max: 220, featuredMin: 260 }
    : { min: 180, max: 220, featuredMin: 0 };
}

export function clampOrb(
  slotH: number,
  reserve: number,
  min: number,
  max: number
): number {
  return Math.min(max, Math.max(min, slotH - reserve));
}

/** Outfit equity px. L12 sizes only — no 340 breakpoint. */
export function orbEquityPx(size: number): number {
  if (size >= 500) return 48;
  if (size >= 420) return 44;
  if (size >= 360) return 42;
  return 36;
}
