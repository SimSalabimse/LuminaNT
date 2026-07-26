/**
 * Shared nb-NO date/time formatters for Ledger filters and non-odds surfaces.
 * Odds kickoff cells keep `formatKickoffDisplay` in odds.ts.
 */

function toDate(input: string | Date | number | null | undefined): Date | null {
  if (input == null || input === "") return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === "number") {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const raw = String(input).trim();
  if (!raw) return null;
  // Date-only YYYY-MM-DD → local noon to avoid UTC day-shift near midnight
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T12:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date only, nb-NO (e.g. 26.07.2026). */
export function formatDateNb(
  input: string | Date | number | null | undefined
): string {
  const d = toDate(input);
  if (!d) return input == null || input === "" ? "—" : String(input);
  return d.toLocaleDateString("nb-NO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Date + time, nb-NO (e.g. 26.07.2026, 14:30). */
export function formatDateTimeNb(
  input: string | Date | number | null | undefined
): string {
  const d = toDate(input);
  if (!d) return input == null || input === "" ? "—" : String(input);
  return d.toLocaleString("nb-NO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
