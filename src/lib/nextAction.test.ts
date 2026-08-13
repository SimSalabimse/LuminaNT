import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import { buildNextActionInput, nextActionToday } from "./nextAction";

const NINE_FIELDS = [
  "allPlaceAcked",
  "canBet",
  "coverageComplete",
  "coverageLoaded",
  "fullCoverageEmpty",
  "nUnfinished",
  "pendingUnacked",
  "placeRows",
  "remaining",
] as const;

function bet(over: Partial<Bet> & Pick<Bet, "bet_id">): Bet {
  return {
    date: "2026-08-13",
    match: "A vs B",
    selection: "1",
    decimal_odds: 2,
    stake_nok: 10,
    result: "Pending",
    p_l_nok: 0,
    payout_nok: 0,
    sport: "football",
    market_type: "",
    odds_band: "",
    research_grade: "",
    phase: "",
    notes: "",
    source: "",
    created_at: "",
    updated_at: "",
    ...over,
  };
}

const clear = {
  canBet: true,
  remaining: 30,
  pendingUnacked: 0,
  coverageLoaded: true,
  coverageComplete: true,
  nUnfinished: 0,
  placeRows: 0,
  allPlaceAcked: false,
  fullCoverageEmpty: false,
};

describe("nextActionToday", () => {
  it("closes the day when can_bet is false and remaining < 10", () => {
    const r = nextActionToday({ ...clear, canBet: false, remaining: 8 });
    expect(r.title).toMatch(/Daily room closed/);
    expect(r.urgent).toBe(true);
  });

  it("asks for place-ack when Pending rows exist", () => {
    const r = nextActionToday({ ...clear, pendingUnacked: 3 });
    expect(r.title).toBe("Place on NT, then place-ack (3).");
  });

  it("reports unfinished coverage", () => {
    const r = nextActionToday({
      ...clear,
      coverageComplete: false,
      nUnfinished: 5,
    });
    expect(r.title).toBe("Desk-run file unfinished — n_unfinished=5.");
  });

  it("waits for results when slip is logged and acked", () => {
    const r = nextActionToday({
      ...clear,
      placeRows: 2,
      allPlaceAcked: true,
    });
    expect(r.title).toMatch(/Slip logged/);
  });

  it("treats full_coverage_empty as not a failed night", () => {
    const r = nextActionToday({ ...clear, fullCoverageEmpty: true });
    expect(r.title).toMatch(/0 survivors/);
  });

  it("is clear only when can_bet and remaining ≥ 10", () => {
    expect(nextActionToday(clear).title).toBe("Clear to size new risk");
    expect(nextActionToday({ ...clear, remaining: 9 }).title).not.toBe(
      "Clear to size new risk"
    );
  });
});

describe("buildNextActionInput", () => {
  const status = { canBet: true, remaining: 40 };

  it("emits exactly the nine helper fields", () => {
    const input = buildNextActionInput(
      {
        coverage_ledger: {
          coverage_complete: false,
          n_unfinished: 3,
          n_events: 4,
          full_coverage_empty: false,
        },
      },
      [{ betId: "b1", match: "A vs B", selection: "1" }],
      status,
      [bet({ bet_id: "b1", result: "Pending" })]
    );
    expect(Object.keys(input).sort()).toEqual([...NINE_FIELDS]);
    expect(input.canBet).toBe(true);
    expect(input.remaining).toBe(40);
    expect(input.pendingUnacked).toBe(1);
    expect(input.coverageLoaded).toBe(true);
    expect(input.coverageComplete).toBe(false);
    expect(input.nUnfinished).toBe(3);
    expect(input.placeRows).toBe(1);
    expect(input.allPlaceAcked).toBe(false);
    expect(input.fullCoverageEmpty).toBe(false);
  });

  it("counts pending via betId join", () => {
    const input = buildNextActionInput(
      {},
      [
        { betId: "p1", match: "A vs B", selection: "1" },
        { betId: "p2", match: "C vs D", selection: "X" },
      ],
      status,
      [
        bet({ bet_id: "p1", result: "Pending" }),
        bet({ bet_id: "p2", match: "C vs D", selection: "X", result: "ConfirmedPlaced" }),
      ]
    );
    expect(input.pendingUnacked).toBe(1);
    expect(input.allPlaceAcked).toBe(false);
  });

  it("counts pending via lowercase match+selection when betId is missing", () => {
    const input = buildNextActionInput(
      { coverage_ledger: null },
      [{ betId: null, match: "Viking vs Brann", selection: "Over 2.5" }],
      status,
      [
        bet({
          bet_id: "x",
          match: "viking vs brann",
          selection: "over 2.5",
          result: "Pending",
        }),
      ]
    );
    expect(input.pendingUnacked).toBe(1);
  });

  it("falls back to match+selection when betId is not on the book", () => {
    const input = buildNextActionInput(
      {},
      [{ betId: "stale-id", match: "A vs B", selection: "1" }],
      status,
      [bet({ bet_id: "real", match: "A vs B", selection: "1", result: "Pending" })]
    );
    expect(input.pendingUnacked).toBe(1);
  });

  it("does not count a card with no ledger row", () => {
    const input = buildNextActionInput(
      {},
      [{ betId: "gone", match: "Nope", selection: "1" }],
      status,
      [bet({ bet_id: "other", result: "Pending" })]
    );
    expect(input.pendingUnacked).toBe(0);
  });

  it("does not count ConfirmedPlaced as pendingUnacked", () => {
    const input = buildNextActionInput(
      {},
      [{ betId: "b1", match: "A vs B", selection: "1" }],
      status,
      [bet({ bet_id: "b1", result: "ConfirmedPlaced" })]
    );
    expect(input.pendingUnacked).toBe(0);
    expect(input.allPlaceAcked).toBe(true);
  });

  it("reads coverage fields from emptySlipInputFromLedger", () => {
    const loaded = buildNextActionInput(
      {
        coverage_ledger: {
          coverage_complete: true,
          n_unfinished: 0,
          n_events: 2,
          full_coverage_empty: true,
        },
      },
      [],
      status,
      []
    );
    expect(loaded.coverageLoaded).toBe(true);
    expect(loaded.coverageComplete).toBe(true);
    expect(loaded.nUnfinished).toBe(0);
    expect(loaded.fullCoverageEmpty).toBe(true);
    expect(loaded.placeRows).toBe(0);
    expect(loaded.allPlaceAcked).toBe(false);
  });

  it("nulls missing coverage and treats missing full_coverage_empty as false", () => {
    const missing = buildNextActionInput(null, [], { canBet: false, remaining: 0 }, []);
    expect(missing.coverageLoaded).toBe(false);
    expect(missing.coverageComplete).toBeNull();
    expect(missing.nUnfinished).toBeNull();
    expect(missing.fullCoverageEmpty).toBe(false);

    const noFlag = buildNextActionInput(
      { coverage_ledger: { coverage_complete: true, n_events: 1 } },
      [],
      status,
      []
    );
    expect(noFlag.fullCoverageEmpty).toBe(false);
    expect(noFlag.coverageComplete).toBe(true);
  });
});
