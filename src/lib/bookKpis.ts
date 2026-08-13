/**
 * Book KPI rail — full-book counts. Filtered chip counts stay in the view.
 * Pending is isPendingResult only (D10); gold never means P/L.
 */
import type { Bet } from "@/types";
import {
  isConfirmedPlacedResult,
  isPendingResult,
} from "@/lib/placeSlip";
import { betCalendarDay } from "@/lib/analytics";
import { isSettled, normalizeResultKey } from "@/lib/utils";

export type BookKpis = {
  pending: number;
  confirmed: number;
  settledToday: number;
  stakeToday: number;
  plToday: number;
  byResult: Record<string, number>;
};

export type BookStatusBucket = {
  key: string;
  label: string;
  count: number;
};

export const BOOK_EXPORT_FIELDS = [
  "bet_id",
  "date",
  "match",
  "selection",
  "decimal_odds",
  "stake_nok",
  "result",
  "p_l_nok",
  "sport",
  "market_type",
  "phase",
  "research_grade",
] as const;

export type BookExportField = (typeof BOOK_EXPORT_FIELDS)[number];

export type BookExportRow = Pick<Bet, BookExportField>;

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function bookKpis(bets: Bet[], todayOslo: string): BookKpis {
  const day = (todayOslo || "").slice(0, 10);
  let pending = 0;
  let confirmed = 0;
  let settledToday = 0;
  let stakeToday = 0;
  let plToday = 0;
  const byResult: Record<string, number> = {};

  for (const b of bets || []) {
    const key = normalizeResultKey(b.result);
    byResult[key] = (byResult[key] || 0) + 1;

    // D10: ConfirmedPlaced is open risk but not Pending.
    if (isPendingResult(b.result)) pending += 1;
    if (isConfirmedPlacedResult(b.result)) confirmed += 1;

    if (isSettled(b.result) && betCalendarDay(b, "settlement") === day) {
      settledToday += 1;
      stakeToday += num(b.stake_nok);
      plToday += num(b.p_l_nok);
    }
  }

  return {
    pending,
    confirmed,
    settledToday,
    stakeToday,
    plToday,
    byResult,
  };
}

/** Status overview buckets. Void+Push are one tile; refunded only if present. */
export function bookStatusOverview(
  byResult: Record<string, number>
): BookStatusBucket[] {
  const r = byResult || {};
  const buckets: BookStatusBucket[] = [
    { key: "pending", label: "Pending", count: r.pending || 0 },
    { key: "confirmedplaced", label: "Confirmed", count: r.confirmedplaced || 0 },
    { key: "win", label: "Won", count: r.win || 0 },
    { key: "loss", label: "Lost", count: r.loss || 0 },
    {
      key: "voidpush",
      label: "Void / Push",
      count: (r.void || 0) + (r.push || 0),
    },
    { key: "abandoned", label: "Abandoned", count: r.abandoned || 0 },
  ];
  if ((r.refunded || 0) > 0) {
    buckets.push({ key: "refunded", label: "Refunded", count: r.refunded });
  }
  return buckets;
}

export function bookExportRecords(rows: Bet[]): BookExportRow[] {
  return (rows || []).map((b) => ({
    bet_id: String(b.bet_id ?? ""),
    date: String(b.date ?? ""),
    match: String(b.match ?? ""),
    selection: String(b.selection ?? ""),
    decimal_odds: num(b.decimal_odds),
    stake_nok: num(b.stake_nok),
    result: String(b.result ?? ""),
    p_l_nok: num(b.p_l_nok),
    sport: String(b.sport ?? ""),
    market_type: String(b.market_type ?? ""),
    phase: String(b.phase ?? ""),
    research_grade: String(b.research_grade ?? ""),
  }));
}

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function bookExportCsv(rows: Bet[]): string {
  const records = bookExportRecords(rows);
  const header = BOOK_EXPORT_FIELDS.join(",");
  const body = records.map((r) =>
    BOOK_EXPORT_FIELDS.map((k) => csvCell(r[k])).join(",")
  );
  return [header, ...body].join("\n");
}
