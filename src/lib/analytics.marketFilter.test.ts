/**
 * Phase 1 review fix: filterBets / betIdsForDim honor resolveFamilyKey
 * (HUB / TOTALS / CS / cat=) so Ledger chips and Families drill work.
 */
import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import {
  betIdsForDim,
  emptyFilters,
  filterBets,
} from "./analytics";
import {
  aggregateFamilyPerformance,
  resolveFamilyKey,
} from "./familyPerformance";

function bet(
  partial: Partial<Bet> & Pick<Bet, "bet_id" | "result">
): Bet {
  return {
    date: "2026-08-01",
    match: "A vs B",
    selection: "Home",
    decimal_odds: 2.0,
    stake_nok: 10,
    p_l_nok: 10,
    payout_nok: 20,
    sport: "Football",
    market_type: "HUB",
    market_family: "Match result",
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

const book: Bet[] = [
  bet({
    bet_id: "hub-cat",
    result: "Win",
    notes: "cat=HUB EV=0.04",
    market_family: "Match result",
    market_type: "Vinner",
    selection: "Home",
  }),
  bet({
    bet_id: "hub-map",
    result: "Loss",
    notes: "EV=0.03",
    market_family: "Match result",
    market_type: "HUB",
    selection: "Away",
    p_l_nok: -10,
  }),
  bet({
    bet_id: "totals-ou",
    result: "Win",
    notes: "cat=TOTALS explore=thin",
    market_family: "Totals Over",
    market_type: "Totalt antall mål - Over/Under 2.5",
    selection: "Over 2.5",
    p_l_nok: 12,
  }),
  bet({
    bet_id: "cs",
    result: "Win",
    notes: "",
    market_family: "Clean sheet",
    market_type: "Holder nullen",
    selection: "Home clean sheet",
  }),
  bet({
    bet_id: "exact",
    result: "Loss",
    notes: "cat=ExactSets",
    market_family: "Other",
    market_type: "",
    selection: "2-0",
    p_l_nok: -8,
  }),
];

describe("filterBets marketTypes + resolveFamilyKey", () => {
  it("chip HUB matches cat=HUB and mapped Match result", () => {
    const filtered = filterBets(book, {
      ...emptyFilters(),
      marketTypes: ["HUB"],
    });
    expect(filtered.map((b) => b.bet_id).sort()).toEqual([
      "hub-cat",
      "hub-map",
    ]);
  });

  it("chip TOTALS matches cat=TOTALS and Totals Over family", () => {
    const filtered = filterBets(book, {
      ...emptyFilters(),
      marketTypes: ["TOTALS"],
    });
    expect(filtered.map((b) => b.bet_id)).toEqual(["totals-ou"]);
  });

  it("chip CS matches Clean sheet via map", () => {
    const filtered = filterBets(book, {
      ...emptyFilters(),
      marketTypes: ["CS"],
    });
    expect(filtered.map((b) => b.bet_id)).toEqual(["cs"]);
  });

  it("chip ExactSets matches novel cat= code", () => {
    const filtered = filterBets(book, {
      ...emptyFilters(),
      marketTypes: ["ExactSets"],
    });
    expect(filtered.map((b) => b.bet_id)).toEqual(["exact"]);
  });

  it("Families-style filterPatch marketTypes+betIds does not empty the set", () => {
    const rows = aggregateFamilyPerformance(book, "family");
    const hub = rows.find((r) => r.key === "HUB");
    expect(hub).toBeTruthy();
    expect(hub!.betIds.length).toBeGreaterThan(0);

    // Regression: old filterBets AND-failed marketTypes HUB against Match result
    const filtered = filterBets(book, {
      ...emptyFilters(),
      betIds: hub!.betIds,
      marketTypes: ["HUB"],
    });
    expect(filtered.map((b) => b.bet_id).sort()).toEqual(
      [...hub!.betIds].sort()
    );
    expect(filtered.length).toBe(hub!.n);
  });

  it("betIds-only forensic path retains all grain (Families preferred drill)", () => {
    const rows = aggregateFamilyPerformance(book, "family");
    const totals = rows.find((r) => r.key === "TOTALS")!;
    const filtered = filterBets(book, {
      ...emptyFilters(),
      betIds: totals.betIds,
      marketTypes: [], // cleared in Families drill filterPatch
    });
    expect(filtered.map((b) => b.bet_id)).toEqual(totals.betIds);
  });
});

describe("betIdsForDim market_family + resolveFamilyKey", () => {
  it("collects HUB by canonical key", () => {
    const ids = betIdsForDim(book, "market_family", "HUB");
    expect(ids.sort()).toEqual(["hub-cat", "hub-map"]);
  });

  it("collects TOTALS by canonical key", () => {
    expect(betIdsForDim(book, "market_family", "TOTALS")).toEqual([
      "totals-ou",
    ]);
  });
});

describe("resolveFamilyKey alignment", () => {
  it("book tickets resolve to chip keys", () => {
    expect(resolveFamilyKey(book[0])).toBe("HUB");
    expect(resolveFamilyKey(book[1])).toBe("HUB");
    expect(resolveFamilyKey(book[2])).toBe("TOTALS");
    expect(resolveFamilyKey(book[3])).toBe("CS");
    expect(resolveFamilyKey(book[4])).toBe("ExactSets");
  });
});
