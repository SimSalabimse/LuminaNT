/**
 * PR12: settlement-day forensic drill + chart day axis coherence.
 * Phase 1 PR-B: periodWindows uses Europe/Oslo settlement axis.
 */
import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import {
  betCalendarDay,
  betIdsForDim,
  calendarHeatmap,
  dailyPl,
  edgeDecaySeries,
  eraDayIndex,
  equityCurve,
  filterBets,
  emptyFilters,
  DEFAULT_ERA_START,
  periodWindows,
  addCalendarDays,
  missingSettlementTimestamp,
  computeMetrics,
} from "./analytics";
import { isSettled } from "./utils";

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

describe("betCalendarDay", () => {
  it("match mode uses ticket kickoff date", () => {
    const b = bet({
      bet_id: "1",
      date: "2026-03-14",
      result: "Win",
      updated_at: "2026-03-14T23:30:00Z",
    });
    expect(betCalendarDay(b, "match")).toBe("2026-03-14");
  });

  it("settlement mode uses Europe/Oslo day from updated_at", () => {
    const b = bet({
      bet_id: "1",
      date: "2026-03-14",
      result: "Win",
      // 23:30 UTC = 00:30 next day Oslo (CET)
      updated_at: "2026-03-14T23:30:00Z",
    });
    expect(betCalendarDay(b, "settlement")).toBe("2026-03-15");
  });
});

describe("settlement-day forensic grain (PR12)", () => {
  const bets: Bet[] = [
    bet({
      bet_id: "match-only",
      date: "2026-03-15",
      result: "Win",
      p_l_nok: 5,
      updated_at: "2026-03-14T12:00:00Z",
    }),
    bet({
      bet_id: "settle-day",
      date: "2026-03-14",
      result: "Loss",
      p_l_nok: -10,
      updated_at: "2026-03-14T23:30:00Z",
    }),
    bet({
      bet_id: "both",
      date: "2026-03-15",
      result: "Win",
      p_l_nok: 8,
      updated_at: "2026-03-15T10:00:00Z",
    }),
  ];

  it("betIdsForDim(date) default settlement does not use match date", () => {
    const ids = betIdsForDim(bets, "date", "2026-03-15");
    expect(ids.sort()).toEqual(["both", "settle-day"]);
    expect(ids).not.toContain("match-only");
  });

  it("betIdsForDim(date, match) keeps kickoff day grain", () => {
    const ids = betIdsForDim(bets, "date", "2026-03-15", {
      dateMode: "match",
    });
    expect(ids.sort()).toEqual(["both", "match-only"]);
    expect(ids).not.toContain("settle-day");
  });

  it("dailyPl settlement buckets match forensic ids", () => {
    const rows = dailyPl(bets, "settlement");
    const day = rows.find((r) => r.date === "2026-03-15");
    expect(day).toBeTruthy();
    expect(day!.pl).toBe(-2); // -10 + 8
    const ids = betIdsForDim(bets, "date", "2026-03-15", {
      dateMode: "settlement",
    });
    const grainPl = bets
      .filter((b) => ids.includes(b.bet_id))
      .reduce((s, b) => s + b.p_l_nok, 0);
    expect(grainPl).toBe(day!.pl);
  });

  it("equityCurve settlement day keys match dailyPl", () => {
    const eq = equityCurve(bets, 500, "settlement");
    const daily = dailyPl(bets, "settlement");
    expect(eq.map((p) => p.date)).toEqual(daily.map((r) => r.date));
  });

  it("calendarHeatmap default is settlement day", () => {
    const heat = calendarHeatmap(bets);
    const cell = heat.find((h) => h.date === "2026-03-15");
    expect(cell?.count).toBe(2);
    expect(cell?.pl).toBe(-2);
  });

  it("filterBets with settlement betIds is not gutted by match dateFrom/To", () => {
    const ids = betIdsForDim(bets, "date", "2026-03-15", {
      dateMode: "settlement",
    });
    const wrong = filterBets(bets, {
      ...emptyFilters(),
      betIds: ids,
      dateFrom: "2026-03-15",
      dateTo: "2026-03-15",
    });
    expect(wrong.map((b) => b.bet_id).sort()).not.toEqual(ids.sort());

    const right = filterBets(bets, {
      ...emptyFilters(),
      betIds: ids,
      dateFrom: "",
      dateTo: "",
    });
    expect(right.map((b) => b.bet_id).sort()).toEqual(ids.sort());
  });
});

describe("eraDayIndex + edgeDecaySeries (bankroll era days)", () => {
  it("era_start is Day 1, next calendar day is Day 2", () => {
    expect(eraDayIndex("2026-07-28", DEFAULT_ERA_START)).toBe(1);
    expect(eraDayIndex("2026-07-29", DEFAULT_ERA_START)).toBe(2);
    expect(eraDayIndex("2026-07-27", DEFAULT_ERA_START)).toBeNull();
  });

  it("edgeDecaySeries buckets ROI by era day (not place→settle lag)", () => {
    const era = "2026-07-28";
    const sample: Bet[] = [
      bet({
        bet_id: "d1a",
        date: "2026-07-28",
        result: "Win",
        stake_nok: 10,
        p_l_nok: 10,
        updated_at: "2026-07-28T12:00:00Z",
      }),
      bet({
        bet_id: "d1b",
        date: "2026-07-28",
        result: "Loss",
        stake_nok: 10,
        p_l_nok: -10,
        updated_at: "2026-07-28T18:00:00Z",
      }),
      bet({
        bet_id: "d2",
        date: "2026-07-29",
        result: "Win",
        stake_nok: 20,
        p_l_nok: 10,
        updated_at: "2026-07-29T12:00:00Z",
      }),
    ];
    const series = edgeDecaySeries(sample, era);
    expect(series.map((r) => r.bucket)).toEqual(["Day 1", "Day 2"]);
    expect(series[0].n).toBe(2);
    expect(series[0].pl).toBe(0);
    expect(series[0].roi).toBe(0); // 0/20
    expect(series[1].n).toBe(1);
    expect(series[1].pl).toBe(10);
    expect(series[1].roi).toBe(0.5); // 10/20
  });
});

describe("periodWindows (Europe/Oslo settlement axis)", () => {
  it("builds last-N and prior-N from a fixed end day", () => {
    const w = periodWindows(14, { now: "2026-08-06" });
    expect(w.aTo).toBe("2026-08-06");
    expect(w.aFrom).toBe(addCalendarDays("2026-08-06", -13));
    expect(w.bTo).toBe(addCalendarDays(w.aFrom, -1));
    expect(w.bFrom).toBe(addCalendarDays(w.bTo, -13));
  });

  it("includes Oslo-dated settles in last 14d (N > 0)", () => {
    // Freeze “today” so the fixture is stable regardless of wall clock
    const today = "2026-08-06";
    const w = periodWindows(14, { now: today });

    const book: Bet[] = [
      bet({
        bet_id: "oslo-recent",
        // Match was earlier; settlement updated_at lands in last 14d Oslo
        date: "2026-07-20",
        result: "Win",
        p_l_nok: 12,
        // 2026-08-01 evening UTC → still 2026-08-01 or 02 Oslo (within window)
        updated_at: "2026-08-01T18:00:00Z",
      }),
      bet({
        bet_id: "oslo-midnight-edge",
        date: "2026-07-28",
        result: "Loss",
        p_l_nok: -8,
        // 23:30 UTC 2026-08-05 → 01:30 Oslo 2026-08-06 (inside last 14d)
        updated_at: "2026-08-05T23:30:00Z",
      }),
      bet({
        bet_id: "old-settle",
        date: "2026-06-01",
        result: "Win",
        p_l_nok: 5,
        updated_at: "2026-06-02T12:00:00Z",
      }),
      bet({
        bet_id: "pending",
        date: "2026-08-05",
        result: "Pending",
        p_l_nok: 0,
        updated_at: "2026-08-05T10:00:00Z",
      }),
    ];

    const inWin = (b: Bet, from: string, to: string) => {
      const d = betCalendarDay(b, "settlement");
      return !!d && d >= from && d <= to;
    };

    const last14 = book.filter((b) => inWin(b, w.aFrom, w.aTo));
    const settledLast14 = last14.filter((b) => isSettled(b.result));
    expect(settledLast14.map((b) => b.bet_id).sort()).toEqual([
      "oslo-midnight-edge",
      "oslo-recent",
    ]);
    expect(settledLast14.length).toBeGreaterThan(0);

    const metrics = computeMetrics(last14, 500);
    expect(metrics.settledCount).toBe(2);
    expect(metrics.totalPl).toBe(4); // 12 - 8
  });

  it("flags missing updated_at for match-date fallback note", () => {
    expect(missingSettlementTimestamp({ updated_at: "" })).toBe(true);
    expect(missingSettlementTimestamp({ updated_at: "not-a-date" })).toBe(true);
    expect(
      missingSettlementTimestamp({ updated_at: "2026-08-01T12:00:00Z" })
    ).toBe(false);
  });

  it("period compare uses settlement day not match date alone", () => {
    const w = periodWindows(14, { now: "2026-08-06" });
    // Match date outside window, settlement inside
    const b = bet({
      bet_id: "lag",
      date: "2026-07-01",
      result: "Win",
      updated_at: "2026-08-03T15:00:00Z",
    });
    expect(betCalendarDay(b, "match")).toBe("2026-07-01");
    expect(betCalendarDay(b, "settlement")).toBe("2026-08-03");
    expect(betCalendarDay(b, "settlement") >= w.aFrom).toBe(true);
    expect(betCalendarDay(b, "settlement") <= w.aTo).toBe(true);
    // Match-date filter would wrongly exclude
    expect(b.date >= w.aFrom && b.date <= w.aTo).toBe(false);
  });
});
