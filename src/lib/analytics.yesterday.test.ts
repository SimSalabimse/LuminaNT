import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import { yesterdaySettledRows } from "./analytics";

function bet(partial: Partial<Bet> & Pick<Bet, "bet_id" | "date" | "result">): Bet {
  return {
    match: "A vs B",
    selection: "Over 2.5",
    decimal_odds: 2.0,
    stake_nok: 10,
    p_l_nok: 10,
    payout_nok: 20,
    sport: "Football",
    market_type: "Totals",
    odds_band: "1.8-2.2",
    research_grade: "B",
    phase: "2",
    notes: "",
    source: "live",
    created_at: partial.date + "T10:00:00Z",
    updated_at: partial.updated_at || partial.date + "T22:00:00Z",
    ...partial,
  };
}

describe("yesterdaySettledRows", () => {
  const now = "2026-08-06";

  it("uses Oslo settlement day, not match date", () => {
    const book: Bet[] = [
      bet({
        bet_id: "oslo-midnight",
        date: "2026-08-01",
        result: "Win",
        p_l_nok: 12,
        // 23:30 UTC 2026-08-04 → 01:30 Oslo 2026-08-05 (yesterday)
        updated_at: "2026-08-04T23:30:00Z",
      }),
      bet({
        bet_id: "match-yesterday-settle-today",
        date: "2026-08-05",
        result: "Win",
        p_l_nok: 20,
        updated_at: "2026-08-06T10:00:00Z",
      }),
      bet({
        bet_id: "pending",
        date: "2026-08-05",
        result: "Pending",
        p_l_nok: 0,
        updated_at: "2026-08-05T12:00:00Z",
      }),
    ];
    const y = yesterdaySettledRows(book, { now });
    expect(y.day).toBe("2026-08-05");
    expect(y.rows.map((b) => b.bet_id)).toEqual(["oslo-midnight"]);
  });

  it("empty Oslo day yields 0 P/L and 0–0", () => {
    const book: Bet[] = [
      bet({
        bet_id: "today-only",
        date: "2026-08-06",
        result: "Win",
        p_l_nok: 8,
        updated_at: "2026-08-06T11:00:00Z",
      }),
    ];
    const y = yesterdaySettledRows(book, { now });
    expect(y.day).toBe("2026-08-05");
    expect(y.rows).toEqual([]);
    expect(y.pl).toBe(0);
    expect(y.wins).toBe(0);
    expect(y.losses).toBe(0);
  });

  it("sums p_l_nok of yesterday settles only", () => {
    const book: Bet[] = [
      bet({
        bet_id: "w",
        date: "2026-08-05",
        result: "Win",
        p_l_nok: 12.5,
        updated_at: "2026-08-05T10:00:00Z",
      }),
      bet({
        bet_id: "l",
        date: "2026-08-05",
        result: "Loss",
        p_l_nok: -8.3,
        updated_at: "2026-08-05T18:00:00Z",
      }),
      bet({
        bet_id: "refund",
        date: "2026-08-05",
        result: "Refunded",
        p_l_nok: 0,
        updated_at: "2026-08-05T19:00:00Z",
      }),
      bet({
        bet_id: "today",
        date: "2026-08-06",
        result: "Win",
        p_l_nok: 40,
        updated_at: "2026-08-06T09:00:00Z",
      }),
    ];
    const y = yesterdaySettledRows(book, { now });
    expect(y.rows.map((b) => b.bet_id)).toEqual(["w", "l", "refund"]);
    expect(y.pl).toBe(4.2);
  });

  it("counts W–L from those rows", () => {
    const book: Bet[] = [
      bet({
        bet_id: "w1",
        date: "2026-08-05",
        result: "Win",
        p_l_nok: 10,
        updated_at: "2026-08-05T10:00:00Z",
      }),
      bet({
        bet_id: "w2",
        date: "2026-08-05",
        result: "Win",
        p_l_nok: 6,
        updated_at: "2026-08-05T11:00:00Z",
      }),
      bet({
        bet_id: "l1",
        date: "2026-08-05",
        result: "Loss",
        p_l_nok: -10,
        updated_at: "2026-08-05T12:00:00Z",
      }),
      bet({
        bet_id: "push",
        date: "2026-08-05",
        result: "Push",
        p_l_nok: 0,
        updated_at: "2026-08-05T13:00:00Z",
      }),
    ];
    const y = yesterdaySettledRows(book, { now });
    expect(y.wins).toBe(2);
    expect(y.losses).toBe(1);
    expect(y.rows).toHaveLength(4);
  });
});
