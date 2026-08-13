import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import {
  BOOK_EXPORT_FIELDS,
  bookExportCsv,
  bookExportRecords,
  bookKpis,
  bookStatusOverview,
} from "./bookKpis";
import { isOpenRisk } from "./utils";

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "result">
): Bet {
  const date = partial.date || "2026-08-13";
  return {
    match: "A vs B",
    selection: "Over 2.5",
    decimal_odds: 2,
    stake_nok: 10,
    p_l_nok: 0,
    payout_nok: 0,
    sport: "Football",
    market_type: "Totals",
    odds_band: "1.8-2.2",
    research_grade: "B",
    phase: "2",
    notes: "",
    source: "live",
    created_at: `${date}T10:00:00Z`,
    updated_at: partial.updated_at || `${date}T22:00:00Z`,
    date,
    ...partial,
  };
}

const TODAY = "2026-08-13";

describe("bookKpis", () => {
  it("returns zeros on an empty book", () => {
    expect(bookKpis([], TODAY)).toEqual({
      pending: 0,
      confirmed: 0,
      settledToday: 0,
      stakeToday: 0,
      plToday: 0,
      byResult: {},
    });
  });

  it("counts Pending via isPendingResult only — not ConfirmedPlaced / isOpenRisk", () => {
    const book = [
      bet({ bet_id: "p", result: "Pending" }),
      bet({ bet_id: "p2", result: "pending" }),
      bet({ bet_id: "c", result: "ConfirmedPlaced", stake_nok: 50 }),
      bet({ bet_id: "c2", result: "Confirmed Placed" }),
      bet({ bet_id: "w", result: "Win", p_l_nok: 12, stake_nok: 20 }),
    ];
    const k = bookKpis(book, TODAY);
    expect(k.pending).toBe(2);
    expect(k.confirmed).toBe(2);
    expect(k.pending).not.toBe(book.filter((b) => isOpenRisk(b.result)).length);
    expect(k.byResult.pending).toBe(2);
    expect(k.byResult.confirmedplaced).toBe(2);
    expect(k.byResult.win).toBe(1);
  });

  it("does not mix ConfirmedPlaced into Pending even when it is open risk", () => {
    const book = [
      bet({ bet_id: "c", result: "ConfirmedPlaced" }),
      bet({ bet_id: "c-hyphen", result: "confirmed_placed" }),
    ];
    const k = bookKpis(book, TODAY);
    expect(k.pending).toBe(0);
    expect(k.confirmed).toBe(2);
    expect(book.every((b) => isOpenRisk(b.result))).toBe(true);
  });

  it("settledToday uses Oslo settlement day, not match date", () => {
    const book = [
      bet({
        bet_id: "match-today-settle-yesterday",
        date: TODAY,
        result: "Win",
        stake_nok: 40,
        p_l_nok: 30,
        // 22:00 UTC 12th → 00:00 Oslo 13th? 22:00 UTC Aug 12 = 00:00 CEST Aug 13.
        // Use a clearly-yesterday Oslo stamp: 10:00 UTC Aug 12 = 12:00 Oslo Aug 12.
        updated_at: "2026-08-12T10:00:00Z",
      }),
      bet({
        bet_id: "match-yesterday-settle-today",
        date: "2026-08-12",
        result: "Loss",
        stake_nok: 25,
        p_l_nok: -25,
        updated_at: "2026-08-13T08:00:00Z",
      }),
      bet({
        bet_id: "oslo-midnight-today",
        date: "2026-08-10",
        result: "Win",
        stake_nok: 15,
        p_l_nok: 12,
        // 22:30 UTC Aug 12 = 00:30 Oslo Aug 13 (CEST)
        updated_at: "2026-08-12T22:30:00Z",
      }),
    ];
    const k = bookKpis(book, TODAY);
    expect(k.settledToday).toBe(2);
    expect(k.stakeToday).toBe(40);
    expect(k.plToday).toBe(-13);
  });

  it("does not count Pending, ConfirmedPlaced, or Abandoned as settled today", () => {
    const book = [
      bet({
        bet_id: "p",
        result: "Pending",
        stake_nok: 80,
        p_l_nok: 0,
        updated_at: "2026-08-13T12:00:00Z",
      }),
      bet({
        bet_id: "c",
        result: "ConfirmedPlaced",
        stake_nok: 90,
        p_l_nok: 0,
        updated_at: "2026-08-13T12:00:00Z",
      }),
      bet({
        bet_id: "a",
        result: "Abandoned",
        stake_nok: 70,
        p_l_nok: -70,
        updated_at: "2026-08-13T12:00:00Z",
      }),
      bet({
        bet_id: "w",
        result: "Win",
        stake_nok: 10,
        p_l_nok: 8,
        updated_at: "2026-08-13T12:00:00Z",
      }),
    ];
    const k = bookKpis(book, TODAY);
    expect(k.settledToday).toBe(1);
    expect(k.stakeToday).toBe(10);
    expect(k.plToday).toBe(8);
    expect(k.pending).toBe(1);
    expect(k.confirmed).toBe(1);
    expect(k.byResult.abandoned).toBe(1);
  });

  it("includes Refunded / Void / Push in settled today and keys byResult via normalizeResultKey", () => {
    const book = [
      bet({
        bet_id: "r",
        result: "Refunded",
        stake_nok: 10,
        p_l_nok: 0,
        updated_at: "2026-08-13T11:00:00Z",
      }),
      bet({
        bet_id: "v",
        result: "void",
        stake_nok: 5,
        p_l_nok: 0,
        updated_at: "2026-08-13T11:00:00Z",
      }),
      bet({
        bet_id: "u",
        result: "Push",
        stake_nok: 7,
        p_l_nok: 0,
        updated_at: "2026-08-13T11:00:00Z",
      }),
    ];
    const k = bookKpis(book, TODAY);
    expect(k.settledToday).toBe(3);
    expect(k.stakeToday).toBe(22);
    expect(k.plToday).toBe(0);
    expect(k.byResult.refunded).toBe(1);
    expect(k.byResult.void).toBe(1);
    expect(k.byResult.push).toBe(1);
  });

  it("does not label a rolling 24h window — only the Oslo calendar day", () => {
    const book = [
      bet({
        bet_id: "almost-24h",
        date: "2026-08-12",
        result: "Win",
        stake_nok: 100,
        p_l_nok: 80,
        updated_at: "2026-08-12T23:00:00Z",
      }),
    ];
    // 23:00 UTC Aug 12 = 01:00 Oslo Aug 13 — this IS today Oslo, so it counts.
    // A stamp that is <24h ago but still yesterday Oslo must not count:
    const yesterdayOslo = [
      bet({
        bet_id: "yesterday-evening",
        date: "2026-08-12",
        result: "Win",
        stake_nok: 100,
        p_l_nok: 80,
        updated_at: "2026-08-12T15:00:00Z",
      }),
    ];
    expect(bookKpis(yesterdayOslo, TODAY).settledToday).toBe(0);
    expect(bookKpis(book, TODAY).settledToday).toBe(1);
  });
});

describe("bookStatusOverview", () => {
  it("keeps Void+Push as one bucket and omits Refunded when zero", () => {
    const rows = bookStatusOverview({
      pending: 2,
      confirmedplaced: 1,
      win: 4,
      loss: 3,
      void: 1,
      push: 2,
      abandoned: 1,
    });
    expect(rows.map((r) => r.key)).toEqual([
      "pending",
      "confirmedplaced",
      "win",
      "loss",
      "voidpush",
      "abandoned",
    ]);
    expect(rows.find((r) => r.key === "voidpush")?.count).toBe(3);
    expect(rows.find((r) => r.key === "refunded")).toBeUndefined();
  });

  it("appends Refunded only when count > 0", () => {
    const rows = bookStatusOverview({ refunded: 2, win: 1 });
    expect(rows.find((r) => r.key === "refunded")?.count).toBe(2);
  });
});

describe("book export", () => {
  it("emits the locked column set", () => {
    expect(BOOK_EXPORT_FIELDS).toEqual([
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
    ]);
  });

  it("CSV-escapes commas and quotes; JSON keeps NOK numbers", () => {
    const rows = [
      bet({
        bet_id: "x,1",
        result: "Win",
        match: 'Alpha, "Beta" vs Gamma',
        selection: "Over 2.5",
        decimal_odds: 1.95,
        stake_nok: 12.5,
        p_l_nok: 11.88,
        sport: "Football",
        market_type: "Totals",
        phase: "2",
        research_grade: "A",
      }),
    ];
    const csv = bookExportCsv(rows);
    expect(csv.split("\n")[0]).toBe(BOOK_EXPORT_FIELDS.join(","));
    expect(csv).toContain('"x,1"');
    expect(csv).toContain('"Alpha, ""Beta"" vs Gamma"');
    const rec = bookExportRecords(rows)[0];
    expect(rec.stake_nok).toBe(12.5);
    expect(rec.p_l_nok).toBe(11.88);
    expect(rec.decimal_odds).toBe(1.95);
  });

  it("exports display-row order, not the full book", () => {
    const display = [
      bet({ bet_id: "only", result: "Loss", p_l_nok: -10 }),
    ];
    expect(bookExportRecords(display)).toHaveLength(1);
    expect(bookExportRecords(display)[0].bet_id).toBe("only");
  });
});
