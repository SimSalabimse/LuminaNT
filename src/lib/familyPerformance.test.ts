import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import {
  aggregateFamilyPerformance,
  familyPerformanceSummary,
  mapToDisplayFamily,
  resolveFamilyKey,
  resolveExploreBucket,
} from "./familyPerformance";

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "result">
): Bet {
  return {
    date: "2026-08-01",
    match: "A vs B",
    selection: "Over 2.5",
    decimal_odds: 2.0,
    stake_nok: 10,
    p_l_nok: 10,
    payout_nok: 20,
    sport: "Football",
    market_type: "Totals",
    market_family: "Totals Over",
    odds_band: "1.8-2.2",
    research_grade: "B",
    phase: "2",
    notes: "",
    source: "live",
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T22:00:00Z",
    ...partial,
  };
}

describe("mapToDisplayFamily / resolveFamilyKey priority", () => {
  it("maps Match result / HUB → HUB", () => {
    expect(mapToDisplayFamily("Match result")).toBe("HUB");
    expect(mapToDisplayFamily("HUB")).toBe("HUB");
  });

  it("maps Totals sides → TOTALS", () => {
    expect(mapToDisplayFamily("Totals Over")).toBe("TOTALS");
    expect(mapToDisplayFamily("Totals Under")).toBe("TOTALS");
    expect(mapToDisplayFamily("Totals")).toBe("TOTALS");
  });

  it("maps Clean sheet → CS", () => {
    expect(mapToDisplayFamily("Clean sheet")).toBe("CS");
    expect(mapToDisplayFamily("CS")).toBe("CS");
  });

  it("prefers cat= over market_family", () => {
    const b = bet({
      bet_id: "1",
      result: "Win",
      market_family: "Match result",
      notes: "cat=ExactSets explore=zero",
    });
    expect(resolveFamilyKey(b)).toBe("ExactSets");
  });

  it("selection Eksakt antall sett → ExactSets without cat=", () => {
    const b = bet({
      bet_id: "1b",
      result: "Win",
      selection: "Eksakt antall sett (best av 3): 3",
      market_type: "Other",
      market_family: "Other",
      notes: "p_model=0.46; EV=+0.035",
    });
    expect(resolveFamilyKey(b)).toBe("ExactSets");
  });

  it("falls back to market_family map when no cat=", () => {
    const b = bet({
      bet_id: "2",
      result: "Win",
      market_family: "Match result",
      selection: "Home",
      market_type: "HUB",
      notes: "EV=0.03",
    });
    expect(resolveFamilyKey(b)).toBe("HUB");
  });

  it("infers when market_family missing", () => {
    const b = bet({
      bet_id: "3",
      result: "Loss",
      market_family: undefined,
      market_type: "",
      selection: "Begge lag scorer",
      notes: "",
    });
    expect(resolveFamilyKey(b)).toBe("BTTS");
  });

  it("selection Games total → GamesTotal (not Other)", () => {
    const b = bet({
      bet_id: "g1",
      result: "Win",
      selection: "Totalt antall games Over 22.5",
      market_type: "Other",
      market_family: "Other",
      notes: "p_model=0.52",
    });
    expect(resolveFamilyKey(b)).toBe("GamesTotal");
  });

  it("selection team total → TEAM_TOTALS", () => {
    const b = bet({
      bet_id: "tt1",
      result: "Win",
      selection: "Bristol City Totalt 1.5",
      market_type: "Other",
      market_family: "Other",
      notes: "",
    });
    expect(resolveFamilyKey(b)).toBe("TEAM_TOTALS");
  });

  it("selection corners → CORNERS", () => {
    const b = bet({
      bet_id: "c1",
      result: "Loss",
      selection: "Totalt antall hjørnespark Over 9.5",
      market_type: "Other",
      market_family: "Other",
      notes: "",
    });
    expect(resolveFamilyKey(b)).toBe("CORNERS");
  });

  it("cat=TEAM_TOTALS wins over Other market_family", () => {
    const b = bet({
      bet_id: "tt2",
      result: "Win",
      selection: "something ambiguous",
      market_family: "Other",
      notes: "cat=TEAM_TOTALS explore=thin",
    });
    expect(resolveFamilyKey(b)).toBe("TEAM_TOTALS");
  });
});

describe("aggregateFamilyPerformance", () => {
  const book: Bet[] = [
    bet({
      bet_id: "w1",
      result: "Win",
      stake_nok: 20,
      p_l_nok: 18,
      notes: "cat=HUB",
      sport: "Football",
    }),
    bet({
      bet_id: "l1",
      result: "Loss",
      stake_nok: 10,
      p_l_nok: -10,
      notes: "cat=HUB",
      sport: "Football",
    }),
    bet({
      bet_id: "w2",
      result: "Win",
      stake_nok: 15,
      p_l_nok: 12,
      notes: "cat=TOTALS explore=thin",
      sport: "Tennis",
      market_family: "Totals Over",
    }),
    bet({
      bet_id: "ab",
      result: "Abandoned",
      stake_nok: 50,
      p_l_nok: 0,
      notes: "cat=HUB",
      sport: "Football",
    }),
    bet({
      bet_id: "pend",
      result: "Pending",
      stake_nok: 30,
      p_l_nok: 0,
      notes: "cat=HUB",
    }),
  ];

  it("aggregates family with n, W-L, stake, P/L, WR, ROI", () => {
    const rows = aggregateFamilyPerformance(book, "family");
    const hub = rows.find((r) => r.key === "HUB");
    expect(hub).toBeTruthy();
    expect(hub!.n).toBe(2);
    expect(hub!.wins).toBe(1);
    expect(hub!.losses).toBe(1);
    expect(hub!.stake).toBe(30);
    expect(hub!.pl).toBe(8);
    expect(hub!.wr).toBeCloseTo(0.5);
    expect(hub!.roi).toBeCloseTo(8 / 30);
    expect(hub!.betIds.sort()).toEqual(["l1", "w1"]);
  });

  it("excludes Abandoned by default", () => {
    const rows = aggregateFamilyPerformance(book, "family");
    const hub = rows.find((r) => r.key === "HUB")!;
    expect(hub.n).toBe(2);
    expect(hub.betIds).not.toContain("ab");
    expect(hub.betIds).not.toContain("pend");
  });

  it("can include Abandoned when opted in", () => {
    const rows = aggregateFamilyPerformance(book, "family", {
      includeAbandoned: true,
    });
    // Abandoned is not isSettled — includeAbandoned expands sample
    // Our filter: isSettled || isAbandoned when includeAbandoned
    const hub = rows.find((r) => r.key === "HUB")!;
    expect(hub.n).toBe(3);
    expect(hub.betIds).toContain("ab");
  });

  it("aggregates by sport", () => {
    const rows = aggregateFamilyPerformance(book, "sport");
    const fb = rows.find((r) => r.key === "Football");
    expect(fb?.n).toBe(2);
    const tn = rows.find((r) => r.key === "Tennis");
    expect(tn?.n).toBe(1);
  });

  it("aggregates explore with explicit thin", () => {
    const rows = aggregateFamilyPerformance(book, "explore");
    const thin = rows.find((r) => r.key === "thin");
    expect(thin?.n).toBeGreaterThanOrEqual(1);
    expect(thin?.betIds).toContain("w2");
  });

  it("marks derived thin when family n < 3 and no explore=", () => {
    // HUB has n=2 → derived thin for those tickets without explore=
    const rows = aggregateFamilyPerformance(book, "explore");
    const thin = rows.find((r) => r.key === "thin");
    expect(thin).toBeTruthy();
    // HUB tickets + TOTALS explore=thin
    expect(thin!.n).toBe(3);
    expect(thin!.tag).toBe("derived");
  });

  it("summary matches row totals", () => {
    const rows = aggregateFamilyPerformance(book, "family");
    const s = familyPerformanceSummary(rows);
    expect(s.n).toBe(3);
    expect(s.pl).toBe(20); // 18 - 10 + 12
    expect(s.stake).toBe(45);
  });
});

describe("resolveExploreBucket", () => {
  it("uses explicit zero", () => {
    const b = bet({
      bet_id: "z",
      result: "Win",
      notes: "explore=zero cat=HUB",
    });
    const m = new Map([["HUB", 10]]);
    expect(resolveExploreBucket(b, m)).toEqual({
      bucket: "zero",
      derived: false,
    });
  });

  it("familiar when family n >= 3", () => {
    const b = bet({
      bet_id: "f",
      result: "Win",
      notes: "cat=HUB",
      market_family: "Match result",
    });
    const m = new Map([["HUB", 5]]);
    expect(resolveExploreBucket(b, m)).toEqual({
      bucket: "familiar",
      derived: false,
    });
  });
});
