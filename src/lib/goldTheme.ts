import type { AppSettings, GoldTheme } from "@/types";

export const GOLD_INTENSITY_DEFAULT = 75;
export const OBSIDIAN_INTENSITY_CAP = 40;

const GOLD_THEMES: ReadonlySet<GoldTheme> = new Set([
  "imperial",
  "obsidian",
  "spectrum",
]);

export function normalizeGoldTheme(theme: unknown): GoldTheme {
  return GOLD_THEMES.has(theme as GoldTheme) ? (theme as GoldTheme) : "imperial";
}

/** Visual intensity 0–100. Obsidian caps at 40; stored value is unchanged. */
export function appliedGoldIntensity(
  stored: number | undefined,
  theme: AppSettings["goldTheme"]
): number {
  const n = Number.isFinite(stored) ? Number(stored) : GOLD_INTENSITY_DEFAULT;
  const clamped = Math.max(0, Math.min(100, n));
  return theme === "obsidian" ? Math.min(clamped, OBSIDIAN_INTENSITY_CAP) : clamped;
}
