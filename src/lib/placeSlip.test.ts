import { describe, expect, it } from "vitest";
import type { Bet } from "@/types";
import type { ShortlistCard } from "@/lib/capital";
import {
  allPlaceRowsAcked,
  kickoffLabel,
  resolveLedger,
  stalePlaceIds,
} from "./placeSlip";

function bet(id: string, result: string): Bet {
  return {
    bet_id: id,
    date: "2026-08-13",
    match: "A vs B",
    selection: "Over",
    decimal_odds: 2,
    stake_nok: 10,
    result,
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
  };
}

describe("stalePlaceIds", () => {
  it("does not warn for Pending or ConfirmedPlaced", () => {
    expect(
      stalePlaceIds(
        ["a", "b"],
        [bet("a", "Pending"), bet("b", "ConfirmedPlaced")]
      )
    ).toEqual([]);
  });

  it("warns when the id is missing or settled/abandoned", () => {
    expect(
      stalePlaceIds(
        ["gone", "done", "abd"],
        [bet("done", "Win"), bet("abd", "Abandoned")]
      )
    ).toEqual(["gone", "done", "abd"]);
  });
});

describe("allPlaceRowsAcked", () => {
  it("is false when a bet_id is unmatched", () => {
    expect(
      allPlaceRowsAcked([{ betId: "missing" }], [bet("other", "Pending")])
    ).toBe(false);
  });

  it("is true when every id is on the book and not Pending", () => {
    expect(
      allPlaceRowsAcked(
        [{ betId: "a" }, { betId: "b" }],
        [bet("a", "ConfirmedPlaced"), bet("b", "ConfirmedPlaced")]
      )
    ).toBe(true);
  });

  it("is false when any row is still Pending", () => {
    expect(
      allPlaceRowsAcked(
        [{ betId: "a" }],
        [bet("a", "Pending")]
      )
    ).toBe(false);
  });
});

describe("resolveLedger", () => {
  it("joins betId first, else case-insensitive match+selection", () => {
    const byId = bet("b1", "Pending");
    const bySel = {
      ...bet("b2", "Pending"),
      match: "Viking vs Sandefjord",
      selection: "Viking",
    };
    const other = {
      ...bet("b9", "Pending"),
      match: "Other vs X",
      selection: "Other",
    };
    const card = {
      id: "c1",
      match: "viking vs sandefjord",
      selection: "VIKING",
      odds: 1.28,
      stake: 10,
      ev: null,
      grade: "",
      band: "",
      pModel: null,
      sizeMode: null,
      unit: null,
      rules: null,
      betId: "b1",
      result: null,
      status: "open",
      statusReason: "",
      notes: "",
    } as ShortlistCard;
    expect(resolveLedger(card, [other, bySel, byId])?.bet_id).toBe("b1");
    expect(
      resolveLedger({ ...card, betId: null }, [other, bySel])?.bet_id
    ).toBe("b2");
  });
});

describe("kickoffLabel", () => {
  it("does not treat ledger date as kickoff", () => {
    expect(kickoffLabel(bet("a", "Pending"))).toBeNull();
  });

  it("reads a kickoff field or notes token", () => {
    expect(
      kickoffLabel({ ...bet("a", "Pending"), kickoff: "2026-08-13T17:00" })
    ).toBe("2026-08-13T17:00");
    expect(
      kickoffLabel({
        ...bet("a", "Pending"),
        notes: "EV=0.04; kickoff=18:30; cat=TOTALS",
      })
    ).toBe("18:30");
  });
});
